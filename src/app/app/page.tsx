import { Suspense } from "react";
import Link from "next/link";
import { AtivarPush } from "@/components/ativar-push";
import { Cabecalho, Carregando, Cartao, Vazio } from "@/components/ui";
import { exigirLogin } from "@/lib/auth";
import { celulasLideradas } from "@/lib/celulas/acesso";
import { acessoPainel } from "@/lib/painel";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { quando } from "@/modulos/celulas/ui";

export default function InicioPage() {
  return <Suspense fallback={<Carregando />}><Inicio /></Suspense>;
}

/** O que a pessoa precisa fazer agora, juntando todos os módulos. */
async function Inicio() {
  const u = await exigirLogin();
  const db = supabaseAdmin();
  const agora = new Date().toISOString();
  const lidera = await celulasLideradas(u.pessoaId);
  const [{ data: escalas }, { data: relatorios }, { count: acompanhar }, { data: ingressos }, { areas }] = await Promise.all([
    db.from("escalas")
      .select("id, status, ministerio_funcoes(nome), compromissos!inner(id, titulo, inicio, escala_status, cancelado)")
      .eq("pessoa_id", u.pessoaId).neq("status", "recusado").eq("compromissos.escala_status", "publicada").eq("compromissos.cancelado", false).gte("compromissos.inicio", agora),
    lidera.length
      ? db.from("encontros").select("id, inicio, celulas(nome, fuso)").in("celula_id", lidera).eq("status", "previsto").lte("inicio", agora).order("inicio")
      : Promise.resolve({ data: [] }),
    db.from("acompanhamentos").select("id", { count: "exact", head: true }).eq("responsavel_id", u.pessoaId).in("status", ["aberto", "em_andamento"]),
    db.from("inscricoes").select("id, status, pedido_id, eventos!inner(nome, inicio, fim)").eq("pessoa_id", u.pessoaId).neq("status", "cancelada").gte("eventos.fim", agora),
    acessoPainel(u),
  ]);
  type C = { id: string; titulo: string; inicio: string };
  const proximas = (escalas ?? []).map((e) => ({ ...e, c: e.compromissos as unknown as C })).sort((a, b) => a.c.inicio.localeCompare(b.c.inicio));
  const confirmar = proximas.filter((e) => e.status === "pendente").length;
  const alerta = "flex justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 p-4 font-medium text-amber-900";
  const temPendencia = confirmar > 0 || !!relatorios?.length || !!acompanhar;
  const vazio = !temPendencia && !proximas.length && !ingressos?.length;
  return (
    <>
      <Cabecalho titulo={`Olá, ${u.nome.split(" ")[0]}`}>
        {areas.size > 0 && <Link href="/painel" className="text-sm text-slate-600 underline">Abrir painel</Link>}
      </Cabecalho>
      <AtivarPush />
      {confirmar > 0 && <Link href="/app/escala" className={alerta}><span>{confirmar === 1 ? "1 escala" : `${confirmar} escalas`} pra confirmar</span><span aria-hidden>→</span></Link>}
      {(relatorios ?? []).map((r) => {
        const c = r.celulas as unknown as { nome: string; fuso: string };
        return <Link key={r.id} href={`/app/celula/relatorio/${r.id}`} className={alerta}><span>Relatório de {c.nome}, {quando(r.inicio, c.fuso)}</span><span aria-hidden>→</span></Link>;
      })}
      {!!acompanhar && <Link href="/app/celula/acompanhamentos" className={alerta}><span>{acompanhar === 1 ? "1 pessoa" : `${acompanhar} pessoas`} pra acompanhar</span><span aria-hidden>→</span></Link>}
      {proximas.length > 0 && <h2 className="font-medium">Próximas escalas</h2>}
      {proximas.slice(0, 3).map((e) => (
        <Link key={e.id} href={`/app/compromissos/${e.c.id}`}>
          <Cartao className="hover:border-slate-400">
            <p className="font-medium">{e.c.titulo}</p>
            <p className="text-sm text-slate-600">{quando(e.c.inicio)} · {(e.ministerio_funcoes as unknown as { nome: string }).nome}</p>
          </Cartao>
        </Link>
      ))}
      {!!ingressos?.length && <h2 className="font-medium">Meus eventos</h2>}
      {(ingressos ?? []).map((i) => (
        <Link key={i.id} href={`/pedido/${i.pedido_id}`}>
          <Cartao className="flex justify-between gap-2 hover:border-slate-400">
            <span className="font-medium">{(i.eventos as unknown as { nome: string }).nome}</span>
            <span className="text-sm text-slate-500">{i.status === "confirmada" ? "Ver QR code" : "Pagamento pendente"}</span>
          </Cartao>
        </Link>
      ))}
      {vazio && <Vazio>Nada pendente por aqui.</Vazio>}
    </>
  );
}
