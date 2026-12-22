import { Suspense } from "react";
import Link from "next/link";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { pessoaAtualId } from "@/lib/celulas/sessao";
import { igrejasSecretaria } from "@/lib/celulas/acesso";
import { Cabecalho, SemLogin } from "../celulas/ui";

export const metadata = { title: "Escola de células" };

export default function EscolaPage() {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-4 p-4 sm:p-6">
      <Cabecalho titulo="Escola de células" />
      <Suspense fallback={<p className="text-slate-500">Carregando…</p>}>
        <Turmas />
      </Suspense>
    </main>
  );
}

async function Turmas() {
  const eu = await pessoaAtualId();
  if (!eu) return <SemLogin />;
  const db = supabaseAdmin();
  const [{ data: aux }, igrejas] = await Promise.all([
    db.from("escola_turma_professores").select("turma_id").eq("pessoa_id", eu),
    igrejasSecretaria(eu),
  ]);
  const filtros = [`professor_id.eq.${eu}`, `coordenador_id.eq.${eu}`];
  if (aux?.length) filtros.push(`id.in.(${aux.map((a) => a.turma_id).join(",")})`);
  if (igrejas.length) filtros.push(`igreja_id.in.(${igrejas.join(",")})`);
  const [{ data: turmas }, { data: minhas }] = await Promise.all([
    db.from("escola_turmas").select("id, nome, encerrada, escola_niveis(nome)").or(filtros.join(",")).order("inicio", { ascending: false }),
    db.from("escola_boletim").select("matricula_id, turma_id, presencas, faltas, frequencia_pct, status").eq("pessoa_id", eu),
  ]);
  return (
    <>
      {(minhas ?? []).length > 0 && (
        <section className="flex flex-col gap-1 text-sm">
          <h2 className="font-medium">Minha frequência</h2>
          {minhas!.map((m) => (
            <p key={m.matricula_id} className="rounded-lg border border-slate-200 bg-white p-2">
              {m.presencas} presenças · {m.faltas} faltas · {m.frequencia_pct ?? "–"}% ({m.status})
            </p>
          ))}
        </section>
      )}
      <section className="flex flex-col gap-1 text-sm">
        <h2 className="font-medium">Turmas que eu acompanho</h2>
        {(turmas ?? []).length === 0 && <p className="text-slate-600">Nenhuma.</p>}
        {(turmas ?? []).map((t) => (
          <Link key={t.id} href={`/escola/turma/${t.id}`} className="flex justify-between rounded-lg border border-slate-200 bg-white p-2">
            <span>{t.nome}</span>
            <span className="text-slate-500">{(t.escola_niveis as unknown as { nome: string }).nome}{t.encerrada && " · encerrada"}</span>
          </Link>
        ))}
      </section>
    </>
  );
}
