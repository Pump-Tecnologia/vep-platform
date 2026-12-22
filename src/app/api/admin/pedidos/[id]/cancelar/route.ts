import type { NextRequest } from "next/server";
import { acaoNoPedido } from "@/lib/pedidos/rota";
import { cancelamentoSchema, cancelarPedido } from "@/lib/pedidos/operacao";
import { AcessoNegado, temPapel } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase/admin";

/** Cancela o pedido inteiro ou parte das inscrições; reembolso opcional (só financeiro). */
export async function POST(req: NextRequest, ctx: RouteContext<"/api/admin/pedidos/[id]/cancelar">) {
  const { id } = await ctx.params;
  return acaoNoPedido(req, id, ["financeiro", "secretaria"], cancelamentoSchema, async (d, u) => {
    if (d.reembolso_centavos) {
      const { data } = await supabaseAdmin().from("pedidos").select("igreja_id").eq("id", id).single();
      if (!temPapel(u, data!.igreja_id, ["financeiro"])) throw new AcessoNegado(403);
    }
    return cancelarPedido(id, d, u.pessoaId);
  });
}
