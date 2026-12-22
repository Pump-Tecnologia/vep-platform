import { Suspense } from "react";
import Link from "next/link";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { pessoaAtualId } from "@/lib/celulas/sessao";
import { celulasVisiveis, gestao } from "@/lib/celulas/acesso";
import { AtivarPush } from "@/components/ativar-push";
import { Cabecalho, SemLogin, quando } from "./ui";

export const metadata = { title: "Minhas células" };

export default function CelulasPage() {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-4 p-4 sm:p-6">
      <Cabecalho titulo="Minhas células" />
      <AtivarPush />
      <Suspense fallback={<p className="text-slate-500">Carregando…</p>}>
        <Lista />
      </Suspense>
    </main>
  );
}

async function Lista() {
  const pessoaId = await pessoaAtualId();
  if (!pessoaId) return <SemLogin />;
  const [visiveis, g] = await Promise.all([celulasVisiveis(pessoaId), gestao(pessoaId)]);
  const atalhos = g.pode && (
    <nav className="flex gap-2 text-sm">
      <Link href="/celulas/estudos" className="rounded-lg border border-slate-300 bg-white px-3 py-2">Publicar estudo</Link>
      <Link href="/celulas/nova" className="rounded-lg border border-slate-300 bg-white px-3 py-2">Nova célula</Link>
    </nav>
  );
  const sempre = (
    <nav className="flex flex-wrap gap-2 text-sm">
      <Link href="/celulas/discipulado" className="rounded-lg border border-slate-300 bg-white px-3 py-2">Discipulado</Link>
      <Link href="/escola" className="rounded-lg border border-slate-300 bg-white px-3 py-2">Escola</Link>
      {[...visiveis.values()].includes("supervisor") && (
        <Link href="/celulas/painel" className="rounded-lg border border-slate-300 bg-white px-3 py-2">Painel da supervisão</Link>
      )}
    </nav>
  );
  if (!visiveis.size)
    return (
      <>
        {atalhos}
        {sempre}
        <p className="text-slate-600">Você ainda não lidera nem supervisiona nenhuma célula.</p>
      </>
    );

  const db = supabaseAdmin();
  const ids = [...visiveis.keys()];
  const agora = new Date().toISOString();
  const [{ data: celulas }, { data: indicadores }, { data: proximos }, { data: pendentes }, { count: acomp }] = await Promise.all([
    db.from("celulas").select("id, nome, fuso, status").in("id", ids).order("nome"),
    db.from("celulas_indicadores").select("celula_id, membros, frequentadores, media_presentes, relatorios_atrasados").in("celula_id", ids),
    db.from("encontros").select("id, celula_id, inicio").in("celula_id", ids).eq("status", "previsto").gt("inicio", agora).order("inicio"),
    db.from("encontros").select("id, celula_id, inicio").in("celula_id", ids).eq("status", "previsto").lte("inicio", agora).order("inicio"),
    db.from("acompanhamentos").select("id", { count: "exact", head: true }).eq("responsavel_id", pessoaId).in("status", ["aberto", "em_andamento"]),
  ]);

  const ind = new Map((indicadores ?? []).map((i) => [i.celula_id, i]));
  const proximo = new Map<string, string>();
  (proximos ?? []).forEach((e) => !proximo.has(e.celula_id) && proximo.set(e.celula_id, e.inicio));
  const minhasPendencias = (pendentes ?? []).filter((e) => visiveis.get(e.celula_id) === "lider");
  const nome = new Map((celulas ?? []).map((c) => [c.id, c]));

  return (
    <>
      {atalhos}
      {sempre}
      {minhasPendencias.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="text-sm font-medium text-red-700">Relatórios pendentes</h2>
          {minhasPendencias.map((e) => (
            <Link key={e.id} href={`/celulas/relatorio/${e.id}`}
              className="flex items-center justify-between rounded-xl border border-red-200 bg-red-50 p-3">
              <span>{nome.get(e.celula_id)?.nome} · {quando(e.inicio, nome.get(e.celula_id)?.fuso)}</span>
              <span className="font-medium text-red-700">Enviar →</span>
            </Link>
          ))}
        </section>
      )}
      {(acomp ?? 0) > 0 && (
        <Link href="/celulas/acompanhamentos" className="rounded-xl border border-sky-200 bg-sky-50 p-3 text-sky-900">
          {acomp} {acomp === 1 ? "pessoa" : "pessoas"} pra acompanhar →
        </Link>
      )}
      <section className="flex flex-col gap-2">
        {(celulas ?? []).map((c) => {
          const i = ind.get(c.id);
          return (
            <Link key={c.id} href={`/celulas/${c.id}`} className="rounded-xl border border-slate-200 bg-white p-4 hover:border-slate-400">
              <div className="flex items-center justify-between">
                <span className="font-medium">{c.nome}</span>
                <span className="text-xs text-slate-500">{visiveis.get(c.id) === "lider" ? "Você lidera" : "Supervisão"}</span>
              </div>
              <div className="mt-1 text-sm text-slate-600">
                {proximo.has(c.id) ? `Próximo: ${quando(proximo.get(c.id)!, c.fuso)}` : "Sem encontro agendado"}
                {i && ` · ${i.membros} membros · média ${i.media_presentes ?? "–"}`}
                {i && i.relatorios_atrasados > 0 && <span className="text-red-700"> · {i.relatorios_atrasados} relatório(s) atrasado(s)</span>}
              </div>
            </Link>
          );
        })}
      </section>
    </>
  );
}
