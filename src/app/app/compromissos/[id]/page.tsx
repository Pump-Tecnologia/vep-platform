import { Suspense } from "react";
import { Carregando } from "@/components/ui";
import { Compromisso } from "@/modulos/ministerios/compromisso";

export const metadata = { title: "Escala" };

export default function Page({ params }: PageProps<"/app/compromissos/[id]">) {
  return <Suspense fallback={<Carregando />}>{params.then((p) => <Compromisso id={p.id} ambiente="app" />)}</Suspense>;
}
