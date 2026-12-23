import { Suspense } from "react";
import type { Aba } from "@/components/abas";
import { Faixa, FaixaVazia } from "@/components/ui";
import { exigirLojaPagina } from "@/lib/loja/equipe";
import { pode } from "@/lib/permissoes";
import { supabaseAdmin } from "@/lib/supabase/admin";

export default function LojaLayout({ children, params }: LayoutProps<"/painel/loja/[igreja]">) {
  return (
    <>
      <Suspense fallback={<FaixaVazia />}><Topo params={params} /></Suspense>
      <div className="miolo">{children}</div>
    </>
  );
}

async function Topo({ params }: { params: Promise<{ igreja: string }> }) {
  const { igreja, usuario } = await exigirLojaPagina((await params).igreja, ["loja.vender", "loja.produtos", "loja.caixa"]);
  const base = `/painel/loja/${igreja.id}`;
  const vende = pode(usuario.permissoes, igreja.id, "loja.vender");
  // Pedidos pagos com item ainda não entregue
  const { data: aRetirar } = vende
    ? await supabaseAdmin().from("itens_pedido").select("pedido_id, pedidos!inner(igreja_id, status)").is("entregue_em", null).eq("pedidos.igreja_id", igreja.id).eq("pedidos.status", "pago")
    : { data: [] };
  const n = new Set((aRetirar ?? []).map((i) => i.pedido_id)).size;
  const abas = [
    vende && { href: `${base}/pdv`, nome: "Vender", icone: "balcao" },
    vende && { href: `${base}/retirada`, nome: "Retirada", icone: "entregar", n },
    pode(usuario.permissoes, igreja.id, "loja.produtos") && { href: `${base}/produtos`, nome: "Produtos", icone: "produtos" },
    pode(usuario.permissoes, igreja.id, "loja.caixa") && { href: `${base}/caixa`, nome: "Caixa", icone: "caixa" },
  ].filter(Boolean) as Aba[];
  return <Faixa titulo="Loja" sobre={igreja.nome} arte="loja" abas={abas} />;
}
