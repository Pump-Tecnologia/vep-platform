import { Suspense } from "react";
import Link from "next/link";
import { exigirLojaPagina } from "@/lib/loja/equipe";
import { ProdutoForm } from "../produto-form";
import { eventosParaVinculo } from "../eventos";

export const metadata = { title: "Novo produto" };

export default function NovoProdutoPage({ params }: PageProps<"/admin/loja/[igreja]/produtos/novo">) {
  return (
    <div className="mx-auto w-full max-w-xl">
      <Suspense fallback={<p className="text-slate-500">Carregando…</p>}>
        <Novo params={params} />
      </Suspense>
    </div>
  );
}

async function Novo({ params }: { params: PageProps<"/admin/loja/[igreja]/produtos/novo">["params"] }) {
  const { igreja: igrejaId } = await params;
  const { igreja } = await exigirLojaPagina(igrejaId);
  return (
    <div className="flex flex-col gap-4">
      <Link href={`/admin/loja/${igreja.id}`} className="text-sm text-slate-500">
        ← Loja
      </Link>
      <h1 className="text-2xl font-semibold">Novo produto</h1>
      <ProdutoForm igrejaId={igreja.id} eventos={await eventosParaVinculo(igreja.id)} />
    </div>
  );
}
