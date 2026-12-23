import { Carregando } from "@/components/ui";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { catalogoEquipe } from "@/lib/loja/catalogo";
import { exigirLojaPagina } from "@/lib/loja/equipe";
import { ProdutoForm } from "../produto-form";
import { eventosParaVinculo } from "../eventos";

export const metadata = { title: "Editar produto" };

export default function EditarProdutoPage({ params }: PageProps<"/painel/loja/[igreja]/produtos/[produto]">) {
  return (
    <div className="mx-auto w-full max-w-xl">
      <Suspense fallback={<Carregando />}>
        <Editar params={params} />
      </Suspense>
    </div>
  );
}

async function Editar({ params }: { params: PageProps<"/painel/loja/[igreja]/produtos/[produto]">["params"] }) {
  const { igreja: igrejaId, produto: produtoId } = await params;
  const { igreja } = await exigirLojaPagina(igrejaId, "loja.produtos");
  const produto = (await catalogoEquipe(igreja.id)).find((p) => p.id === produtoId);
  if (!produto) notFound();
  return (
    <div className="flex flex-col gap-4">
      <h2 className="text-lg font-semibold">{produto.nome}</h2>
      <ProdutoForm igrejaId={igreja.id} produto={produto} eventos={await eventosParaVinculo(igreja.id)} />
    </div>
  );
}
