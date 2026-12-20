import { Suspense } from "react";
import Link from "next/link";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { pessoaAtualId } from "@/lib/celulas/sessao";
import { estruturasGeridas, gestao } from "@/lib/celulas/acesso";
import { Cabecalho, SemLogin, agoraMs } from "../ui";
import { FormEstudo } from "../formularios";

export const metadata = { title: "Estudos da semana" };

export default function EstudosPage({ searchParams }: PageProps<"/celulas/estudos">) {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-4 p-4 sm:p-6">
      <Cabecalho titulo="Estudos da semana" voltar="/celulas" />
      <Suspense fallback={<p className="text-slate-500">Carregando…</p>}>
        <Conteudo searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Conteudo({ searchParams }: Pick<PageProps<"/celulas/estudos">, "searchParams">) {
  const { ok } = await searchParams;
  const pessoaId = await pessoaAtualId();
  if (!pessoaId) return <SemLogin />;
  const [g, estruturas] = await Promise.all([gestao(pessoaId), estruturasGeridas(pessoaId)]);
  if (!g.pode) return <p className="text-slate-600">Só a secretaria e os pastores de rede publicam estudos.</p>;

  const db = supabaseAdmin();
  const igrejaIds = [...new Set([...g.igrejas, ...estruturas.map((e) => e.igreja_id)])];
  const [{ data: igrejas }, { data: recentes }] = await Promise.all([
    db.from("igrejas").select("id, nome").in("id", igrejaIds).order("nome"),
    db.from("estudos").select("id, semana, titulo, estruturas(nome)").in("igreja_id", igrejaIds).order("semana", { ascending: false }).limit(12),
  ]);
  // padrão: a próxima segunda (estudo costuma subir no domingo para a semana seguinte)
  const d = new Date(new Date(agoraMs()).toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" }) + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + ((8 - d.getUTCDay()) % 7));
  const hoje = d.toISOString().slice(0, 10);

  return (
    <>
      {ok && <p className="rounded-xl bg-emerald-50 p-3 text-emerald-800">Publicado. Os líderes recebem o aviso em até 15 minutos.</p>}
      <FormEstudo igrejas={igrejas ?? []} estruturas={estruturas} hoje={hoje} podeTodas={g.igrejas.length > 0} />
      <section className="flex flex-col gap-2">
        <h2 className="font-medium">Publicados</h2>
        {(recentes ?? []).map((e) => (
          <Link key={e.id} href={`/celulas/estudos/${e.id}`} className="flex justify-between rounded-xl border border-slate-200 bg-white p-3 text-sm">
            <span>{e.titulo}</span>
            <span className="text-slate-500">
              {new Date(e.semana + "T12:00:00").toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })}
              {" · "}{(e.estruturas as unknown as { nome: string } | null)?.nome ?? "Todas"}
            </span>
          </Link>
        ))}
      </section>
    </>
  );
}
