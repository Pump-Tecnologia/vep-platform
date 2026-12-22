import type { NextRequest } from "next/server";
import { acaoNoPedido } from "@/lib/pedidos/rota";
import { baixaSchema, darBaixa } from "@/lib/pedidos/operacao";

/** Baixa manual: dinheiro, maquininha, PIX direto na conta ou isenção. */
export async function POST(req: NextRequest, ctx: RouteContext<"/api/admin/pedidos/[id]/baixa">) {
  const { id } = await ctx.params;
  return acaoNoPedido(req, id, ["financeiro", "secretaria", "vendedor"], baixaSchema, (d, u) => darBaixa(id, d, u.pessoaId));
}
