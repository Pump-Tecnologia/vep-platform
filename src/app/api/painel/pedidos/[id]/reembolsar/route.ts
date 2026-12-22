import type { NextRequest } from "next/server";
import { acaoNoPedido } from "@/lib/pedidos/rota";
import { reembolsar, reembolsoSchema } from "@/lib/pedidos/operacao";

/** Reembolso (Asaas primeiro, depois devolução em mãos). Só financeiro/admin. */
export async function POST(req: NextRequest, ctx: RouteContext<"/api/painel/pedidos/[id]/reembolsar">) {
  const { id } = await ctx.params;
  return acaoNoPedido(req, id, "financeiro.reembolsar", reembolsoSchema, async (d, u) => ({
    reembolsos: await reembolsar(id, d, u.pessoaId),
  }));
}
