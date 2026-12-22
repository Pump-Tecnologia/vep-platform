import { Suspense } from "react";
import { notFound } from "next/navigation";
import { eventoDaEquipe, exigirPermissao } from "@/lib/auth";
import { CheckinLoader } from "./checkin-loader";

export const metadata = { title: "Check-in" };

export default function CheckinPage({ params }: PageProps<"/painel/eventos/[id]/checkin">) {
  return (
    <Suspense fallback={<p className="text-slate-500">Carregando…</p>}>
      <Conteudo params={params} />
    </Suspense>
  );
}

async function Conteudo({ params }: { params: PageProps<"/painel/eventos/[id]/checkin">["params"] }) {
  const { id } = await params;
  const evento = await eventoDaEquipe(id);
  if (!evento) notFound();
  await exigirPermissao("eventos.checkin", evento.igreja_id);
  return <CheckinLoader eventoId={id} nome={evento.nome} />;
}
