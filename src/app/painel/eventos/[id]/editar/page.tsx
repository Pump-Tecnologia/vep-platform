import { Carregando } from "@/components/ui";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { eventoDaEquipe, exigirPermissao } from "@/lib/auth";
import { carregarConfig } from "@/lib/evento-config";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { EventoEditor, type ConfigTela } from "../../evento-editor";

export const metadata = { title: "Editar evento" };

export default function EditarEventoPage({ params }: PageProps<"/painel/eventos/[id]/editar">) {
  return (
    <Suspense fallback={<Carregando />}>
      <Editar params={params} />
    </Suspense>
  );
}

async function Editar({ params }: { params: PageProps<"/painel/eventos/[id]/editar">["params"] }) {
  const { id } = await params;
  const evento = await eventoDaEquipe(id);
  if (!evento) notFound();
  await exigirPermissao("eventos.editar", evento.igreja_id);
  const db = supabaseAdmin();
  const [config, { data: igreja }, { count }] = await Promise.all([
    carregarConfig(id),
    db.from("igrejas").select("id, nome").eq("id", evento.igreja_id).single(),
    db.from("inscricoes").select("id", { count: "exact", head: true }).eq("evento_id", id),
  ]);
  const inicial: ConfigTela = {
    evento: { ...config.evento, descricao: config.evento.descricao ?? null, local: config.evento.local ?? null },
    tipos: config.tipos,
    lotes: config.lotes,
    onibus: config.onibus,
  };

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
      <EventoEditor inicial={inicial} igrejas={igreja ? [igreja] : []} eventoId={id} temInscricoes={(count ?? 0) > 0} />
    </div>
  );
}
