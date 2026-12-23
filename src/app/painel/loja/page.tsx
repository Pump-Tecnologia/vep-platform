import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Cabecalho, Carregando, Cartao, Vazio } from "@/components/ui";
import { exigirArea, igrejasFiltradas } from "@/lib/painel";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const metadata = { title: "Loja" };

export default function LojasPage() {
  return <Suspense fallback={<Carregando />}><Lojas /></Suspense>;
}

/** Cada igreja tem estoque e caixa próprios: com uma só (ou escolhida no topo), entra direto. */
async function Lojas() {
  const { u } = await exigirArea("loja");
  const ids = await igrejasFiltradas(u, ["loja.vender", "loja.produtos", "loja.caixa"]);
  if (ids.length === 1) redirect(`/painel/loja/${ids[0]}`);
  const { data: igrejas } = await supabaseAdmin().from("igrejas").select("id, nome").in("id", ids).order("nome");
  return (
    <>
      <Cabecalho titulo="Loja" />
      {igrejas?.length ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {igrejas.map((i) => <Link key={i.id} href={`/painel/loja/${i.id}`}><Cartao className="font-medium hover:border-slate-400">{i.nome}</Cartao></Link>)}
        </div>
      ) : <Vazio>Você não tem acesso à loja da igreja escolhida no topo.</Vazio>}
    </>
  );
}
