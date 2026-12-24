import { Suspense } from "react";
import { notFound } from "next/navigation";
import { Cabecalho, Carregando } from "@/components/ui";
import { exigirLogin } from "@/lib/auth";
import { minhaEscola } from "@/lib/escola/aluno";
import { Curso } from "../../curso";

export const metadata = { title: "Escola" };

export default function CursoPage({ params }: PageProps<"/app/escola/curso/[id]">) {
  return <Suspense fallback={<Carregando />}>{params.then((p) => <Pagina id={p.id} />)}</Suspense>;
}

async function Pagina({ id }: { id: string }) {
  const u = await exigirLogin();
  const curso = (await minhaEscola(u.pessoaId)).find((c) => c.turma_id === id);
  if (!curso) notFound();
  return <><Cabecalho titulo="Escolas" voltar="/app/escola" /><Curso c={curso} pessoaId={u.pessoaId} /></>;
}
