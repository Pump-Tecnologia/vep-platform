import { Suspense } from "react";
import { notFound } from "next/navigation";
import { eventoDaEquipe, exigirPermissao } from "@/lib/auth";
import { ocupacaoDoEvento } from "@/lib/quartos";
import { QuartosApp } from "./quartos-app";

export const metadata = { title: "Quartos" };

export default function QuartosPage({ params }: PageProps<"/painel/eventos/[id]/quartos">) {
  return (
    <Suspense fallback={<p className="text-slate-500">Carregando…</p>}>
      <Quartos params={params} />
    </Suspense>
  );
}

async function Quartos({ params }: { params: PageProps<"/painel/eventos/[id]/quartos">["params"] }) {
  const { id } = await params;
  const evento = await eventoDaEquipe(id);
  if (!evento) notFound();
  await exigirPermissao("eventos.editar", evento.igreja_id);
  const inicial = await ocupacaoDoEvento(id);
  return (
    <div className="flex flex-col gap-4">
      <QuartosApp eventoId={id} inicial={inicial} />
    </div>
  );
}
