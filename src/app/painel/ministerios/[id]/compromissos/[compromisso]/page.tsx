import { Suspense } from "react";
import { Carregando } from "@/components/ui";
import { Compromisso } from "@/modulos/ministerios/compromisso";

export const metadata = { title: "Escala" };

export default function Page({ params }: PageProps<"/painel/ministerios/[id]/compromissos/[compromisso]">) {
  return <Suspense fallback={<Carregando />}>{params.then((p) => <Compromisso id={p.compromisso} ambiente="painel" />)}</Suspense>;
}
