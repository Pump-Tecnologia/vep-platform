import type { NextRequest } from "next/server";
import { acaoNoPedido } from "@/lib/pedidos/rota";
import { cobrancaSchema, gerarNovaCobranca } from "@/lib/pedidos/operacao";

/** Nova cobrança na Asaas para o saldo em aberto (cancela as anteriores). */
export async function POST(req: NextRequest, ctx: RouteContext<"/api/painel/pedidos/[id]/cobranca">) {
  const { id } = await ctx.params;
  return acaoNoPedido(req, id, "financeiro.baixar", cobrancaSchema, (d, u) =>
    gerarNovaCobranca(id, d, u.pessoaId),
  );
}
