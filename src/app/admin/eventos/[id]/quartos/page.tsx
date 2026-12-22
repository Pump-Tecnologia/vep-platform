import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { eventoDaEquipe, exigirEquipePagina } from "@/lib/auth";
import { ocupacaoDoEvento } from "@/lib/quartos";
import { QuartosApp } from "./quartos-app";

export const metadata = { title: "Quartos" };

export default function QuartosPage({ params }: PageProps<"/admin/eventos/[id]/quartos">) {
  return (
    <Suspense fallback={<p className="text-slate-500">Carregando…</p>}>
      <Quartos params={params} />
    </Suspense>
  );
}

async function Quartos({ params }: { params: PageProps<"/admin/eventos/[id]/quartos">["params"] }) {
  const { id } = await params;
  const evento = await eventoDaEquipe(id);
  if (!evento) notFound();
  await exigirEquipePagina(evento.igreja_id, ["secretaria"]);
  const inicial = await ocupacaoDoEvento(id);
  return (
    <div className="flex flex-col gap-4">
      <div>
        <Link href={`/admin/eventos/${id}`} className="text-sm text-slate-500">
          ← Painel
        </Link>
        <h1 className="text-2xl font-semibold">Quartos · {evento.nome}</h1>
      </div>
      <QuartosApp eventoId={id} inicial={inicial} />
    </div>
  );
}
