import type { NextRequest } from "next/server";
import { acaoNoPedido } from "@/lib/pedidos/rota";
import { cancelamentoSchema, cancelarPedido } from "@/lib/pedidos/operacao";
import { AcessoNegado } from "@/lib/auth";
import { pode } from "@/lib/permissoes";
import { supabaseAdmin } from "@/lib/supabase/admin";

/** Cancela o pedido inteiro ou parte das inscrições; reembolso opcional (só financeiro). */
export async function POST(req: NextRequest, ctx: RouteContext<"/api/painel/pedidos/[id]/cancelar">) {
  const { id } = await ctx.params;
  return acaoNoPedido(req, id, "financeiro.cancelar", cancelamentoSchema, async (d, u) => {
    if (d.reembolso_centavos) {
      const { data } = await supabaseAdmin().from("pedidos").select("igreja_id").eq("id", id).single();
      if (!pode(u.permissoes, data!.igreja_id, "financeiro.reembolsar")) throw new AcessoNegado(403);
    }
    return cancelarPedido(id, d, u.pessoaId);
  });
}
