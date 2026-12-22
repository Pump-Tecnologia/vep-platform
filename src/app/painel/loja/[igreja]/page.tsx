import { Suspense } from "react";
import { redirect } from "next/navigation";
import { Carregando } from "@/components/ui";
import { exigirLojaPagina } from "@/lib/loja/equipe";
import { pode } from "@/lib/permissoes";

/** Entra na primeira aba que a pessoa pode usar. */
export default function LojaPage({ params }: PageProps<"/painel/loja/[igreja]">) {
  return <Suspense fallback={<Carregando />}><Entrada params={params} /></Suspense>;
}

async function Entrada({ params }: { params: Promise<{ igreja: string }> }) {
  const { igreja, usuario } = await exigirLojaPagina((await params).igreja, ["loja.vender", "loja.produtos", "loja.caixa"]);
  const p = usuario.permissoes;
  const aba = pode(p, igreja.id, "loja.vender") ? "pdv" : pode(p, igreja.id, "loja.produtos") ? "produtos" : "caixa";
  return redirect(`/painel/loja/${igreja.id}/${aba}`);
}
