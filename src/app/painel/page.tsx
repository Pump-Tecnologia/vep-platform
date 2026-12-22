import { Suspense } from "react";
import Link from "next/link";
import { Cabecalho, Carregando, Cartao, Numero } from "@/components/ui";
import { MENU } from "@/components/painel/menu";
import type { Usuario } from "@/lib/auth";
import { filtroCelulas } from "@/lib/celulas/acesso";
import { daquiADias, hojeBR } from "@/lib/datas";
import { brl, dataBR } from "@/lib/format";
import { ministeriosDoPainel } from "@/lib/ministerios/acesso";
import { exigirPainel, igrejasFiltradas } from "@/lib/painel";
import type { AreaId } from "@/lib/permissoes";
import { supabaseAdmin } from "@/lib/supabase/admin";

export default function VisaoGeralPage() {
  return <Suspense fallback={<Carregando />}><VisaoGeral /></Suspense>;
}

type Item = { rotulo: string; valor: string | number; alerta?: boolean; href?: string };
type Resumo = (u: Usuario) => Promise<Item[]>;

/** Um resumo por área. Só roda (e só aparece) o das áreas que a pessoa tem. */
const RESUMOS: Partial<Record<AreaId, Resumo>> = {
  async pessoas(u) {
    const igrejas = await igrejasFiltradas(u, ["pessoas.ver", "pessoas.editar"]);
    const contar = (status: string) => supabaseAdmin().from("pessoas").select("id, vinculos!inner(igreja_id)", { count: "exact", head: true }).in("vinculos.igreja_id", igrejas).eq("vinculos.status", status);
    const [m, v] = await Promise.all([contar("membro"), contar("visitante")]);
    return [
      { rotulo: "Membros", valor: m.count ?? 0, href: "/painel/pessoas?vinculo=membro" },
      { rotulo: "Visitantes", valor: v.count ?? 0, href: "/painel/pessoas?vinculo=visitante" },
    ];
  },
  async celulas(u) {
    const filtro = await filtroCelulas(u, await igrejasFiltradas(u, ["celulas.ver", "celulas.editar"]));
    if (!filtro) return [];
    const db = supabaseAdmin();
    const [{ data }, { count }] = await Promise.all([
      db.from("celulas_indicadores").select("membros, relatorios_atrasados").or(filtro),
      db.from("acompanhamentos").select("id, celulas!inner(id)", { count: "exact", head: true }).in("status", ["aberto", "em_andamento"]).is("ultimo_contato", null).lt("prazo", new Date().toISOString()).or(filtro, { referencedTable: "celulas" }),
    ]);
    const atrasados = (data ?? []).reduce((s, c) => s + (c.relatorios_atrasados ?? 0), 0);
    return [
      { rotulo: "Células", valor: data?.length ?? 0 },
      { rotulo: "Em células", valor: (data ?? []).reduce((s, c) => s + (c.membros ?? 0), 0) },
      { rotulo: "Relatórios atrasados", valor: atrasados, alerta: atrasados > 0 },
      { rotulo: "Visitantes sem contato", valor: count ?? 0, alerta: !!count, href: "/painel/celulas/consolidacao" },
    ];
  },
  async escola(u) {
    const igrejas = await igrejasFiltradas(u, ["escola.ver", "escola.editar"]);
    const { data } = await supabaseAdmin().from("escola_turmas").select("id, escola_matriculas(count)").in("igreja_id", igrejas).eq("encerrada", false).eq("escola_matriculas.status", "ativa");
    return [
      { rotulo: "Turmas em andamento", valor: data?.length ?? 0 },
      { rotulo: "Alunos", valor: (data ?? []).reduce((s, t) => s + ((t.escola_matriculas as unknown as { count: number }[])[0]?.count ?? 0), 0) },
    ];
  },
  async ministerios(u) {
    const ids = (await ministeriosDoPainel(u, await igrejasFiltradas(u, ["ministerios.ver", "ministerios.editar"]))).map((m) => m.id);
    const { data } = await supabaseAdmin()
      .from("compromissos").select("id, escala_status, escalas(status)").in("ministerio_id", ids).eq("cancelado", false).neq("tipo", "ensaio")
      .gte("inicio", daquiADias(0)).lte("inicio", daquiADias(14));
    const semEscala = (data ?? []).filter((c) => c.escala_status !== "publicada").length;
    const semResposta = (data ?? []).filter((c) => c.escala_status === "publicada").flatMap((c) => c.escalas).filter((e) => e.status === "pendente").length;
    return [
      { rotulo: "Ministérios", valor: ids.length },
      { rotulo: "Escalas a publicar (14 dias)", valor: semEscala, alerta: semEscala > 0 },
      { rotulo: "Convocados sem resposta", valor: semResposta },
    ];
  },
  async eventos(u) {
    const { data } = await supabaseAdmin()
      .from("eventos").select("id, nome, inicio, inscricoes(count)").in("igreja_id", await igrejasFiltradas(u, ["eventos.ver", "eventos.editar", "eventos.vender", "eventos.checkin"]))
      .eq("status", "publicado").gte("fim", new Date().toISOString()).eq("inscricoes.status", "confirmada").order("inicio").limit(3);
    return (data ?? []).map((e) => ({ rotulo: `${e.nome}, ${dataBR(e.inicio)}`, valor: `${(e.inscricoes as unknown as { count: number }[])[0]?.count ?? 0} confirmados`, href: `/painel/eventos/${e.id}` }));
  },
  async loja(u) {
    const igrejas = await igrejasFiltradas(u, ["loja.vender", "loja.produtos", "loja.caixa"]);
    const { data } = await supabaseAdmin().from("itens_pedido").select("pedido_id, pedidos!inner(igreja_id, status)").is("entregue_em", null).in("pedidos.igreja_id", igrejas).eq("pedidos.status", "pago").limit(1000);
    return [{ rotulo: "Pedidos pra entregar", valor: new Set((data ?? []).map((i) => i.pedido_id)).size }];
  },
  async financeiro(u) {
    const igrejas = await igrejasFiltradas(u, "financeiro.ver");
    const hoje = hojeBR();
    const db = supabaseAdmin();
    const [{ data }, { count }] = await Promise.all([
      db.rpc("resumo_financeiro", { p_igrejas: igrejas, p_de: `${hoje.slice(0, 7)}-01`, p_ate: hoje }),
      db.from("pedidos").select("id", { count: "exact", head: true }).in("igreja_id", igrejas).not("requer_atencao", "is", null),
    ]);
    return [
      { rotulo: "Recebido no mês", valor: brl(((data ?? []) as { recebido_centavos: number }[]).reduce((s, l) => s + Number(l.recebido_centavos), 0)) },
      { rotulo: "Precisa de atenção", valor: count ?? 0, alerta: !!count, href: "/painel/financeiro?status=atencao" },
    ];
  },
};

async function VisaoGeral() {
  const { u, areas } = await exigirPainel();
  const minhas = MENU.filter((m) => areas.has(m.area));
  return (
    <>
      <Cabecalho titulo="Visão geral" />
      <div className="grid gap-4 lg:grid-cols-2">
        {minhas.map((m) => (
          <Cartao key={m.area}>
            <Link href={m.href} className="font-medium underline-offset-2 hover:underline">{m.nome}</Link>
            <Suspense fallback={<div className="mt-3 h-16" />}><Numeros area={m.area} u={u} /></Suspense>
          </Cartao>
        ))}
      </div>
    </>
  );
}

async function Numeros({ area, u }: { area: AreaId; u: Usuario }) {
  const itens = (await RESUMOS[area]?.(u)) ?? [];
  if (!itens.length) return <p className="mt-2 text-sm text-slate-500">{area === "config" ? "Acessos, perfis, igrejas e lembretes." : "Nada por aqui agora."}</p>;
  return <div className="mt-3 grid grid-cols-2 gap-2">{itens.map((i) => <Numero key={i.rotulo} {...i} />)}</div>;
}
