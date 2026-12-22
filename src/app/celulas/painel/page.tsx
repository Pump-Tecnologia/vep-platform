import { Suspense } from "react";
import Link from "next/link";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { pessoaAtualId } from "@/lib/celulas/sessao";
import { celulasVisiveis } from "@/lib/celulas/acesso";
import { Cabecalho, SemLogin } from "../ui";

export const metadata = { title: "Painel da supervisão" };

export default function PainelPage() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 p-4 sm:p-6">
      <Cabecalho titulo="Painel da supervisão" voltar="/celulas" />
      <Suspense fallback={<p className="text-slate-500">Carregando…</p>}>
        <Painel />
      </Suspense>
    </main>
  );
}

async function Painel() {
  const eu = await pessoaAtualId();
  if (!eu) return <SemLogin />;
  const ids = [...(await celulasVisiveis(eu)).entries()].filter(([, e]) => e === "supervisor").map(([id]) => id);
  if (!ids.length) return <p className="text-slate-600">Você não supervisiona células.</p>;
  const db = supabaseAdmin();
  const [{ data: ind }, { data: saude }] = await Promise.all([
    db.from("celulas_indicadores").select("*").in("celula_id", ids).order("relatorios_atrasados", { ascending: false }),
    db.from("saude_lideres_treinamento").select("pessoa_id, nome, celula, indice, criterios_sem_dado").in("celula_id", ids).order("indice", { ascending: false, nullsFirst: false }),
  ]);
  const t = (ind ?? []).reduce(
    (a, i) => ({ membros: a.membros + i.membros, visit: a.visit + (i.visitantes_8s ?? 0), dec: a.dec + (i.decisoes_8s ?? 0), atras: a.atras + i.relatorios_atrasados }),
    { membros: 0, visit: 0, dec: 0, atras: 0 },
  );

  return (
    <>
      <p className="text-sm text-slate-600">
        {ids.length} células · {t.membros} membros · {t.visit} visitantes e {t.dec} decisões em 8 semanas · {t.atras} relatórios atrasados
      </p>
      <section>
        <h2 className="mb-2 font-medium">Células</h2>
        <table className="w-full text-sm">
          <thead className="text-left text-slate-500">
            <tr><th>Célula</th><th>Membros</th><th>Média</th><th>Visit.</th><th>Atrasados</th></tr>
          </thead>
          <tbody>
            {(ind ?? []).map((i) => (
              <tr key={i.celula_id} className="border-t border-slate-100">
                <td className="py-1.5"><Link className="text-sky-700" href={`/celulas/${i.celula_id}`}>{i.nome}</Link></td>
                <td>{i.membros}</td>
                <td>{i.media_presentes ?? "–"}</td>
                <td>{i.visitantes_8s ?? 0}</td>
                <td className={i.relatorios_atrasados ? "font-medium text-red-700" : ""}>{i.relatorios_atrasados}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <section>
        <h2 className="mb-2 font-medium">Líderes em treinamento</h2>
        <ul className="flex flex-col gap-1 text-sm">
          {(saude ?? []).map((s) => (
            <li key={s.pessoa_id}>
              <Link href={`/celulas/saude/${s.pessoa_id}`} className="flex justify-between rounded-lg border border-slate-200 bg-white p-2">
                <span>{s.nome} <span className="text-slate-500">· {s.celula}</span></span>
                <span className="font-medium">{s.indice ?? "–"}{s.criterios_sem_dado > 0 && <span className="font-normal text-slate-400"> ({s.criterios_sem_dado} sem dado)</span>}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
