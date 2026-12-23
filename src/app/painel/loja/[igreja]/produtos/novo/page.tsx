import { Suspense } from "react";
import { exigirLojaPagina } from "@/lib/loja/equipe";
import { ProdutoForm } from "../produto-form";
import { eventosParaVinculo } from "../eventos";

export const metadata = { title: "Novo produto" };

export default function NovoProdutoPage({ params }: PageProps<"/painel/loja/[igreja]/produtos/novo">) {
  return (
    <div className="mx-auto w-full max-w-xl">
      <Suspense fallback={<p className="text-slate-500">Carregando…</p>}>
        <Novo params={params} />
      </Suspense>
    </div>
  );
}

async function Novo({ params }: { params: PageProps<"/painel/loja/[igreja]/produtos/novo">["params"] }) {
  const { igreja: igrejaId } = await params;
  const { igreja } = await exigirLojaPagina(igrejaId, "loja.produtos");
  return (
    <div className="flex flex-col gap-4">
      <h2 className="text-lg font-semibold">Novo produto</h2>
      <ProdutoForm igrejaId={igreja.id} eventos={await eventosParaVinculo(igreja.id)} />
    </div>
  );
}
