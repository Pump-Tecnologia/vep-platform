import { Suspense } from "react";
import { notFound } from "next/navigation";
import { eventoDaEquipe, exigirEquipePagina } from "@/lib/auth";
import { CheckinLoader } from "./checkin-loader";

export const metadata = { title: "Check-in" };

export default function CheckinPage({ params }: PageProps<"/admin/eventos/[id]/checkin">) {
  return (
    <Suspense fallback={<p className="text-slate-500">Carregando…</p>}>
      <Conteudo params={params} />
    </Suspense>
  );
}

async function Conteudo({ params }: { params: PageProps<"/admin/eventos/[id]/checkin">["params"] }) {
  const { id } = await params;
  const evento = await eventoDaEquipe(id);
  if (!evento) notFound();
  await exigirEquipePagina(evento.igreja_id, ["checkin", "secretaria"]);
  return <CheckinLoader eventoId={id} nome={evento.nome} />;
}
