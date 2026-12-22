import { Suspense } from "react";
import { catalogoPublico } from "@/lib/loja/catalogo";
import { exigirLojaPagina } from "@/lib/loja/equipe";
import { PdvCliente } from "./pdv-cliente";

export const metadata = { title: "PDV" };

export default function PdvPage({ params }: PageProps<"/painel/loja/[igreja]/pdv">) {
  return (
    <div className="mx-auto w-full max-w-xl">
      <Suspense fallback={<p className="text-slate-500">Carregando…</p>}>
        <Pdv params={params} />
      </Suspense>
    </div>
  );
}

async function Pdv({ params }: { params: PageProps<"/painel/loja/[igreja]/pdv">["params"] }) {
  const { igreja: igrejaId } = await params;
  const { igreja } = await exigirLojaPagina(igrejaId, "loja.vender");
  const produtos = await catalogoPublico(igreja.id);
  return (
    <div className="flex flex-col gap-4">
      <h2 className="text-lg font-semibold">Vender · {igreja.nome}</h2>
      <PdvCliente igrejaId={igreja.id} produtos={produtos} />
    </div>
  );
}
