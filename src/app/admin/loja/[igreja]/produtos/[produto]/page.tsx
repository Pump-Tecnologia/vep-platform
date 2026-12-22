import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { catalogoEquipe } from "@/lib/loja/catalogo";
import { exigirLojaPagina } from "@/lib/loja/equipe";
import { ProdutoForm } from "../produto-form";
import { eventosParaVinculo } from "../eventos";

export const metadata = { title: "Editar produto" };

export default function EditarProdutoPage({ params }: PageProps<"/admin/loja/[igreja]/produtos/[produto]">) {
  return (
    <div className="mx-auto w-full max-w-xl">
      <Suspense fallback={<p className="text-slate-500">Carregando…</p>}>
        <Editar params={params} />
      </Suspense>
    </div>
  );
}

async function Editar({ params }: { params: PageProps<"/admin/loja/[igreja]/produtos/[produto]">["params"] }) {
  const { igreja: igrejaId, produto: produtoId } = await params;
  const { igreja } = await exigirLojaPagina(igrejaId);
  const produto = (await catalogoEquipe(igreja.id)).find((p) => p.id === produtoId);
  if (!produto) notFound();
  return (
    <div className="flex flex-col gap-4">
      <Link href={`/admin/loja/${igreja.id}`} className="text-sm text-slate-500">
        ← Loja
      </Link>
      <h1 className="text-2xl font-semibold">{produto.nome}</h1>
      <ProdutoForm igrejaId={igreja.id} produto={produto} eventos={await eventosParaVinculo(igreja.id)} />
    </div>
  );
}
