import { Suspense } from "react";
import { Carregando } from "@/components/ui";
import { Relatorio } from "@/modulos/celulas/relatorio";

export const metadata = { title: "Relatório da célula" };

export default function Page({ params }: PageProps<"/app/celula/relatorio/[encontro]">) {
  return <Suspense fallback={<Carregando />}>{params.then((p) => <Relatorio encontro={p.encontro} ambiente="app" />)}</Suspense>;
}
