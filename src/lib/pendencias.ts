import "server-only";
import { cache } from "react";
import type { Usuario } from "@/lib/auth";
import { filtroCelulas } from "@/lib/celulas/acesso";
import { daquiADias, hojeBR } from "@/lib/datas";
import { dataBR } from "@/lib/format";
import { ministeriosDoPainel } from "@/lib/ministerios/acesso";
import { acessoPainel, igrejasFiltradas } from "@/lib/painel";
import type { AreaId } from "@/lib/permissoes";
import { supabaseAdmin } from "@/lib/supabase/admin";

export interface Pendencia {
  area: AreaId;
  titulo: string;
  /** Onde ou quem, em poucas palavras. */
  detalhe?: string;
  n: number;
  href: string;
  /** Ordem na fila: menor vem antes. */
  peso: number;
}

const EVENTOS_VER = ["eventos.ver", "eventos.editar", "eventos.vender", "eventos.checkin"] as const;

/** Lote sem limite = evento sem total de vagas (null). */
export const totalVagas = (lotes: { vagas: number | null }[]) => (lotes.length && lotes.every((l) => l.vagas) ? lotes.reduce((s, l) => s + l.vagas!, 0) : null);

/** Próximos eventos publicados: ganham lugar próprio na navegação e na visão geral. */
export const proximosEventos = cache(async (u: Usuario) => {
  const { data } = await supabaseAdmin()
    .from("eventos").select("id, nome, inicio, fim, cor, icone, tem_inscricao, igreja_id, inscricoes(count), lotes(vagas)")
    .in("igreja_id", await igrejasFiltradas(u, [...EVENTOS_VER]))
    .eq("status", "publicado").or(`fim.is.null,fim.gte.${new Date().toISOString()}`).eq("inscricoes.status", "confirmada").order("inicio").limit(4);
  return (data ?? []).map((e) => ({
    id: e.id, nome: e.nome, inicio: e.inicio as string | null, fim: e.fim as string | null, cor: e.cor as string | null, icone: e.icone as string | null, inscreve: e.tem_inscricao as boolean,
    confirmados: (e.inscricoes as unknown as { count: number }[])[0]?.count ?? 0,
    vagas: totalVagas(e.lotes as { vagas: number | null }[]),
    dias: e.inicio ? Math.max(0, Math.ceil((Date.parse(e.inicio) - Date.now()) / 864e5)) : null,
  }));
});

const nomes = (l: string[]) => [...new Set(l)].slice(0, 3).join(", ") + (new Set(l).size > 3 ? ` e mais ${new Set(l).size - 3}` : "");

/** Uma linha por evento ou ministério com tarefa vencida. */
function tarefasAtrasadas(area: "eventos" | "ministerios", donos: { id: string; nome: string }[]): Pendencia[] {
  const porDono = new Map<string, { nome: string; n: number }>();
  for (const d of donos) porDono.set(d.id, { nome: d.nome, n: (porDono.get(d.id)?.n ?? 0) + 1 });
  return [...porDono].map(([id, d]) => ({ area, titulo: "Tarefas atrasadas", detalhe: d.nome, n: d.n, peso: 3, href: `/painel/${area}/${id}` }));
}

/** Cada frente diz o que está parado esperando alguém. Área nova: acrescente aqui e ela entra na fila e no menu. */
const FONTES: Partial<Record<AreaId, (u: Usuario) => Promise<Pendencia[]>>> = {
  async eventos(u) {
    const igrejas = await igrejasFiltradas(u, ["eventos.ver", "eventos.editar"]);
    const { data } = await supabaseAdmin().from("tarefas").select("evento_id, eventos!inner(nome, igreja_id, status)").in("eventos.igreja_id", igrejas).neq("eventos.status", "cancelado")
      .is("feita_em", null).lt("prazo", hojeBR()).limit(500);
    return tarefasAtrasadas("eventos", (data ?? []).map((t) => ({ id: t.evento_id!, nome: (t.eventos as unknown as { nome: string }).nome })));
  },
  async financeiro(u) {
    const { data } = await supabaseAdmin().from("pedidos").select("id, comprador:pessoas!pedidos_comprador_id_fkey(nome)")
      .in("igreja_id", await igrejasFiltradas(u, "financeiro.ver")).not("requer_atencao", "is", null).limit(200);
    const l = data ?? [];
    return [{
      area: "financeiro", titulo: "Pedidos com problema", detalhe: nomes(l.map((p) => (p.comprador as unknown as { nome: string }).nome)), n: l.length, peso: 1,
      href: l.length === 1 ? `/painel/financeiro/pedidos/${l[0].id}` : "/painel/financeiro?status=atencao",
    }];
  },
  async ministerios(u) {
    const meus = await ministeriosDoPainel(u, await igrejasFiltradas(u, ["ministerios.ver", "ministerios.editar"]));
    const ids = meus.map((m) => m.id);
    const [{ data }, { data: tarefas }] = await Promise.all([
      supabaseAdmin().from("compromissos").select("ministerio_id, inicio, escala_status, escalas(status)").in("ministerio_id", ids)
        .eq("cancelado", false).neq("tipo", "ensaio").gte("inicio", daquiADias(0)).lte("inicio", daquiADias(14)).order("inicio"),
      supabaseAdmin().from("tarefas").select("ministerio_id").in("ministerio_id", ids).is("feita_em", null).lt("prazo", hojeBR()).limit(500),
    ]);
    const nome = new Map(meus.map((m) => [m.id, m.nome]));
    const abertas = (data ?? []).filter((c) => c.escala_status !== "publicada");
    const semana = daquiADias(7);
    const mudos = (data ?? []).filter((c) => c.escala_status === "publicada" && c.inicio <= semana).flatMap((c) => c.escalas.filter((e) => e.status === "pendente").map(() => c.ministerio_id));
    // Um ministério só: já abre nele
    const destino = (ids: string[]) => (new Set(ids).size === 1 ? `/painel/ministerios/${ids[0]}` : "/painel/ministerios");
    const deQuem = (ids: string[]) => nomes(ids.map((id) => nome.get(id)!));
    const idsAbertas = abertas.map((c) => c.ministerio_id);
    return [
      { area: "ministerios", titulo: "Escalas sem publicar", detalhe: abertas[0] && `${deQuem(idsAbertas)}, a primeira em ${dataBR(abertas[0].inicio)}`, n: abertas.length, peso: abertas[0]?.inicio <= daquiADias(3) ? 2 : 6, href: destino(idsAbertas) },
      { area: "ministerios", titulo: "Convocados sem resposta", detalhe: deQuem(mudos), n: mudos.length, peso: 7, href: destino(mudos) },
      ...tarefasAtrasadas("ministerios", (tarefas ?? []).map((t) => ({ id: t.ministerio_id!, nome: nome.get(t.ministerio_id!)! }))),
    ];
  },
  async celulas(u) {
    const filtro = await filtroCelulas(u, await igrejasFiltradas(u, ["celulas.ver", "celulas.editar"]));
    if (!filtro) return [];
    const db = supabaseAdmin();
    const [{ data: atrasadas }, { data: semContato }] = await Promise.all([
      db.from("celulas_indicadores").select("celula_id, nome, relatorios_atrasados").or(filtro).gt("relatorios_atrasados", 0).order("relatorios_atrasados", { ascending: false }),
      db.from("acompanhamentos").select("id, celulas!inner(nome)").in("status", ["aberto", "em_andamento"]).is("ultimo_contato", null).lt("prazo", new Date().toISOString()).or(filtro, { referencedTable: "celulas" }).limit(500),
    ]);
    return [
      { area: "celulas", titulo: "Visitantes sem contato", detalhe: nomes((semContato ?? []).map((a) => (a.celulas as unknown as { nome: string }).nome)), n: semContato?.length ?? 0, peso: 3, href: "/painel/celulas/consolidacao" },
      { area: "celulas", titulo: "Relatórios atrasados", detalhe: nomes((atrasadas ?? []).map((c) => c.nome)), n: (atrasadas ?? []).reduce((s, c) => s + (c.relatorios_atrasados ?? 0), 0), peso: 4, href: atrasadas?.length === 1 ? `/painel/celulas/${atrasadas[0].celula_id}` : "/painel/celulas" },
    ];
  },
  async loja(u) {
    const { data } = await supabaseAdmin().from("itens_pedido").select("pedido_id, pedidos!inner(igreja_id, status, igrejas(nome))").is("entregue_em", null)
      .in("pedidos.igreja_id", await igrejasFiltradas(u, "loja.vender")).eq("pedidos.status", "pago").limit(1000);
    const porIgreja = new Map<string, { nome: string; pedidos: Set<string> }>();
    for (const i of data ?? []) {
      const p = i.pedidos as unknown as { igreja_id: string; igrejas: { nome: string } };
      const g = porIgreja.get(p.igreja_id) ?? { nome: p.igrejas.nome, pedidos: new Set<string>() };
      g.pedidos.add(i.pedido_id);
      porIgreja.set(p.igreja_id, g);
    }
    return [...porIgreja].map(([id, g]) => ({ area: "loja" as const, titulo: "Pedidos pra entregar", detalhe: g.nome, n: g.pedidos.size, peso: 5, href: `/painel/loja/${id}/retirada` }));
  },
};

/** Fila única do que está parado em tudo que a pessoa cuida, do mais urgente pro menos. */
export const pendencias = cache(async (u: Usuario): Promise<Pendencia[]> => {
  const { areas } = await acessoPainel(u);
  const listas = await Promise.all([...areas].map((a) => FONTES[a]?.(u) ?? []));
  return listas.flat().filter((p) => p.n > 0).sort((a, b) => a.peso - b.peso || b.n - a.n);
});
