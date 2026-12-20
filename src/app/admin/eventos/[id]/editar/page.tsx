import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { eventoDaEquipe, exigirEquipePagina } from "@/lib/auth";
import { carregarConfig } from "@/lib/evento-config";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { EventoEditor, type ConfigTela } from "../../evento-editor";

export const metadata = { title: "Editar evento" };

export default function EditarEventoPage({ params }: PageProps<"/admin/eventos/[id]/editar">) {
  return (
    <Suspense fallback={<p className="text-slate-500">Carregando…</p>}>
      <Editar params={params} />
    </Suspense>
  );
}

async function Editar({ params }: { params: PageProps<"/admin/eventos/[id]/editar">["params"] }) {
  const { id } = await params;
  const evento = await eventoDaEquipe(id);
  if (!evento) notFound();
  await exigirEquipePagina(evento.igreja_id, ["secretaria"]);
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
      <div>
        <Link href={`/admin/eventos/${id}`} className="text-sm text-slate-500">
          ← Painel
        </Link>
        <h1 className="text-2xl font-semibold">Editar · {evento.nome}</h1>
      </div>
      <EventoEditor inicial={inicial} igrejas={igreja ? [igreja] : []} eventoId={id} temInscricoes={(count ?? 0) > 0} />
    </div>
  );
}
