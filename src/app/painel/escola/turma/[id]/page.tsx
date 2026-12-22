import { Suspense } from "react";
import { Carregando } from "@/components/ui";
import { Turma } from "@/modulos/escola/turma";

export const metadata = { title: "Turma" };

export default function Page({ params, searchParams }: PageProps<"/painel/escola/turma/[id]">) {
  return <Suspense fallback={<Carregando />}>{Promise.all([params, searchParams]).then(([p, s]) => <Turma id={p.id} aula={s.aula} ambiente="painel" />)}</Suspense>;
}
