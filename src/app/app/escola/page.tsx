import { Suspense } from "react";
import Link from "next/link";
import { Cabecalho, Carregando, Cartao, Vazio } from "@/components/ui";
import { exigirLogin } from "@/lib/auth";
import { turmasQueEnsino } from "@/lib/escola/acesso";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const metadata = { title: "Escola" };

export default function EscolaPage() {
  return <Suspense fallback={<Carregando />}><Escola /></Suspense>;
}

async function Escola() {
  const u = await exigirLogin();
  const db = supabaseAdmin();
  const ensino = await turmasQueEnsino(u.pessoaId);
  const [{ data: turmas }, { data: minhas }] = await Promise.all([
    db.from("escola_turmas").select("id, nome, encerrada, escola_niveis(nome)").in("id", ensino).order("inicio", { ascending: false }),
    db.from("escola_boletim").select("matricula_id, turma_id, presencas, faltas, frequencia_pct, status").eq("pessoa_id", u.pessoaId),
  ]);
  const { data: nomes } = await db.from("escola_turmas").select("id, nome").in("id", (minhas ?? []).map((m) => m.turma_id));
  return (
    <>
      <Cabecalho titulo="Escola" />
      {(minhas ?? []).map((m) => (
        <Cartao key={m.matricula_id}>
          <p className="font-medium">{nomes?.find((n) => n.id === m.turma_id)?.nome}</p>
          <p className="text-sm text-slate-600">{m.presencas} presenças · {m.faltas} faltas · {m.frequencia_pct ?? "–"}% de frequência</p>
        </Cartao>
      ))}
      {(turmas ?? []).length > 0 && <h2 className="font-medium">Turmas que eu ensino</h2>}
      {(turmas ?? []).map((t) => (
        <Link key={t.id} href={`/app/escola/turma/${t.id}`}>
          <Cartao className="flex justify-between gap-2 hover:border-slate-400">
            <span className="font-medium">{t.nome}</span>
            <span className="text-sm text-slate-500">{(t.escola_niveis as unknown as { nome: string }).nome}{t.encerrada && " · encerrada"}</span>
          </Cartao>
        </Link>
      ))}
      {!minhas?.length && !turmas?.length && <Vazio>Você ainda não está em nenhuma turma da escola.</Vazio>}
    </>
  );
}
