import { Suspense } from "react";
import { Abas } from "@/components/abas";
import { Cabecalho } from "@/components/ui";
import { exigirLojaPagina } from "@/lib/loja/equipe";
import { pode } from "@/lib/permissoes";
import { supabaseAdmin } from "@/lib/supabase/admin";

export default function LojaLayout({ children, params }: LayoutProps<"/painel/loja/[igreja]">) {
  return (
    <>
      <Suspense fallback={<div className="h-20" />}><Topo params={params} /></Suspense>
      {children}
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
    vende && { href: `${base}/pdv`, nome: "Vender" },
    vende && { href: `${base}/retirada`, nome: n ? `Retirada (${n})` : "Retirada" },
    pode(usuario.permissoes, igreja.id, "loja.produtos") && { href: `${base}/produtos`, nome: "Produtos" },
    pode(usuario.permissoes, igreja.id, "loja.caixa") && { href: `${base}/caixa`, nome: "Caixa" },
  ].filter(Boolean) as { href: string; nome: string }[];
  return (
    <>
      <Cabecalho titulo={`Loja · ${igreja.nome}`} />
      <Abas abas={abas} />
    </>
  );
}
