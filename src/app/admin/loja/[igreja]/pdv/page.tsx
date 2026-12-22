import { Suspense } from "react";
import Link from "next/link";
import { catalogoPublico } from "@/lib/loja/catalogo";
import { exigirLojaPagina } from "@/lib/loja/equipe";
import { PdvCliente } from "./pdv-cliente";

export const metadata = { title: "PDV" };

export default function PdvPage({ params }: PageProps<"/admin/loja/[igreja]/pdv">) {
  return (
    <div className="mx-auto w-full max-w-xl">
      <Suspense fallback={<p className="text-slate-500">Carregando…</p>}>
        <Pdv params={params} />
      </Suspense>
    </div>
  );
}

async function Pdv({ params }: { params: PageProps<"/admin/loja/[igreja]/pdv">["params"] }) {
  const { igreja: igrejaId } = await params;
  const { igreja } = await exigirLojaPagina(igrejaId);
  const produtos = await catalogoPublico(igreja.id);
  return (
    <div className="flex flex-col gap-4">
      <Link href={`/admin/loja/${igreja.id}`} className="text-sm text-slate-500">
        ← Loja
      </Link>
      <h1 className="text-2xl font-semibold">Vender · {igreja.nome}</h1>
      <PdvCliente igrejaId={igreja.id} produtos={produtos} />
    </div>
  );
}
