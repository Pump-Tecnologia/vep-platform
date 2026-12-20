import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { eventoDaEquipe, exigirEquipePagina } from "@/lib/auth";
import { opcoesDoEvento } from "@/lib/evento-opcoes";
import { brl } from "@/lib/format";
import { InscricaoForm } from "@/app/e/[slug]/inscricao-form";

export const metadata = { title: "Venda no balcão" };

export default function BalcaoPage({ params }: PageProps<"/admin/eventos/[id]/balcao">) {
  return (
    <div className="mx-auto w-full max-w-xl">
      <Suspense fallback={<p className="text-slate-500">Carregando…</p>}>
        <Balcao params={params} />
      </Suspense>
    </div>
  );
}

async function Balcao({ params }: { params: PageProps<"/admin/eventos/[id]/balcao">["params"] }) {
  const { id } = await params;
  const evento = await eventoDaEquipe(id);
  if (!evento) notFound();
  await exigirEquipePagina(evento.igreja_id, ["vendedor", "secretaria"]);
  const { lote, opcoes } = await opcoesDoEvento(evento);

  return (
    <div className="flex flex-col gap-4">
      <div>
        <Link href={`/admin/eventos/${id}`} className="text-sm text-slate-500">
          ← Painel
        </Link>
        <h1 className="text-2xl font-semibold">Venda no balcão · {evento.nome}</h1>
        {lote && (
          <p className="text-sm text-slate-500">
            {lote.nome}: {opcoes.tipos.map((t) => `${t.nome} ${t.valor == null ? "-" : brl(t.valor)}`).join(" · ")}
          </p>
        )}
      </div>
      {lote && evento.status === "publicado" ? (
        <InscricaoForm
          opcoes={opcoes}
          endpoint={`/api/admin/eventos/${id}/balcao`}
          formas={["PIX", "DINHEIRO", "MAQUININHA"]}
          balcao
        />
      ) : (
        <p className="rounded-xl bg-amber-50 p-4 text-amber-900">Sem lote aberto para venda.</p>
      )}
    </div>
  );
}
