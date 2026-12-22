import { Suspense } from "react";
import { Carregando } from "@/components/ui";
import { Celula } from "@/modulos/celulas/detalhe";

export const metadata = { title: "Célula" };

export default function Page({ params, searchParams }: PageProps<"/painel/celulas/[id]">) {
  return <Suspense fallback={<Carregando />}>{Promise.all([params, searchParams]).then(([p, s]) => <Celula id={p.id} relatorio={s.relatorio} ambiente="painel" />)}</Suspense>;
}
