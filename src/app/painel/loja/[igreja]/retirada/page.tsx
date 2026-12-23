import { Carregando } from "@/components/ui";
import { Suspense } from "react";
import { exigirLojaPagina } from "@/lib/loja/equipe";
import { RetiradaCliente } from "./retirada-cliente";

export const metadata = { title: "Retirada" };

export default function RetiradaPage({ params }: PageProps<"/painel/loja/[igreja]/retirada">) {
  return (
    <div className="mx-auto w-full max-w-xl">
      <Suspense fallback={<Carregando />}>
        <Retirada params={params} />
      </Suspense>
    </div>
  );
}

async function Retirada({ params }: { params: PageProps<"/painel/loja/[igreja]/retirada">["params"] }) {
  const { igreja: igrejaId } = await params;
  const { igreja } = await exigirLojaPagina(igrejaId, "loja.vender");
  return (
    <div className="flex flex-col gap-4">
      <RetiradaCliente igrejaId={igreja.id} />
    </div>
  );
}
