import { Suspense } from "react";
import { notFound } from "next/navigation";
import { eventoDaEquipe, exigirPermissao } from "@/lib/auth";
import { Importador } from "./importador";

export const metadata = { title: "Importar planilha" };

export default function ImportarPage({ params }: PageProps<"/painel/eventos/[id]/importar">) {
  return (
    <Suspense fallback={<p className="text-slate-500">Carregando…</p>}>
      <Conteudo params={params} />
    </Suspense>
  );
}

async function Conteudo({ params }: { params: PageProps<"/painel/eventos/[id]/importar">["params"] }) {
  const { id } = await params;
  const evento = await eventoDaEquipe(id);
  if (!evento) notFound();
  await exigirPermissao("eventos.editar", evento.igreja_id);
  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-slate-600">
        Envie a planilha (Excel ou CSV) das vendas feitas fora do sistema. Você escolhe qual coluna é o quê, valida e só
        depois importa.
      </p>
      <Importador eventoId={id} />
    </div>
  );
}
