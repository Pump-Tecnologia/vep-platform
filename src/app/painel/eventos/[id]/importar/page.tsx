import { Carregando } from "@/components/ui";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { eventoDaEquipe, exigirPermissao } from "@/lib/auth";
import { Importador } from "./importador";

export const metadata = { title: "Importar planilha" };

export default function ImportarPage({ params }: PageProps<"/painel/eventos/[id]/importar">) {
  return (
    <Suspense fallback={<Carregando />}>
      <Conteudo params={params} />
    </Suspense>
  );
}

async function Conteudo({ params }: { params: PageProps<"/painel/eventos/[id]/importar">["params"] }) {
  const { id } = await params;
  const evento = await eventoDaEquipe(id);
  if (!evento) notFound();
  await exigirPermissao("eventos.editar", evento.igreja_id);
  return <Importador eventoId={id} />;
}
