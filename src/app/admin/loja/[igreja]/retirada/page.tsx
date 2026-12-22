import { Suspense } from "react";
import Link from "next/link";
import { exigirLojaPagina } from "@/lib/loja/equipe";
import { RetiradaCliente } from "./retirada-cliente";

export const metadata = { title: "Retirada" };

export default function RetiradaPage({ params }: PageProps<"/admin/loja/[igreja]/retirada">) {
  return (
    <div className="mx-auto w-full max-w-xl">
      <Suspense fallback={<p className="text-slate-500">Carregando…</p>}>
        <Retirada params={params} />
      </Suspense>
    </div>
  );
}

async function Retirada({ params }: { params: PageProps<"/admin/loja/[igreja]/retirada">["params"] }) {
  const { igreja: igrejaId } = await params;
  const { igreja } = await exigirLojaPagina(igrejaId);
  return (
    <div className="flex flex-col gap-4">
      <Link href={`/admin/loja/${igreja.id}`} className="text-sm text-slate-500">
        ← Loja
      </Link>
      <h1 className="text-2xl font-semibold">Retirada de pedidos</h1>
      <RetiradaCliente igrejaId={igreja.id} />
    </div>
  );
}
