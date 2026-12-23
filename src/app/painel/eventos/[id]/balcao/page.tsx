import { Suspense } from "react";
import { notFound } from "next/navigation";
import { eventoDaEquipe, exigirPermissao } from "@/lib/auth";
import { opcoesDoEvento } from "@/lib/evento-opcoes";
import { brl } from "@/lib/format";
import { InscricaoForm } from "@/app/e/[slug]/inscricao-form";

export const metadata = { title: "Venda no balcão" };

export default function BalcaoPage({ params }: PageProps<"/painel/eventos/[id]/balcao">) {
  return (
    <div className="mx-auto w-full max-w-xl">
      <Suspense fallback={<p className="text-slate-500">Carregando…</p>}>
        <Balcao params={params} />
      </Suspense>
    </div>
  );
}

async function Balcao({ params }: { params: PageProps<"/painel/eventos/[id]/balcao">["params"] }) {
  const { id } = await params;
  const evento = await eventoDaEquipe(id);
  if (!evento) notFound();
  await exigirPermissao("eventos.vender", evento.igreja_id);
  const { lote, opcoes } = await opcoesDoEvento(evento);

  return (
    <div className="flex flex-col gap-4">
      {lote && (
        <p className="text-sm text-slate-500">
          {lote.nome}: {opcoes.tipos.map((t) => `${t.nome} ${t.valor == null ? "-" : brl(t.valor)}`).join(" · ")}
        </p>
      )}
      {lote && evento.status === "publicado" ? (
        <InscricaoForm
          opcoes={opcoes}
          endpoint={`/api/painel/eventos/${id}/balcao`}
          formas={["PIX", "DINHEIRO", "MAQUININHA"]}
          balcao
        />
      ) : (
        <p className="rounded-xl bg-amber-50 p-4 text-amber-900">Sem lote aberto para venda.</p>
      )}
    </div>
  );
}
