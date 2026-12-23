import { NextResponse, type NextRequest } from "next/server";
import { exigirPermissaoApi } from "@/lib/auth";
import { carregarPedido } from "@/lib/pedidos/operacao";
import { responderErro } from "@/lib/api";

/** Pedido completo: inscrições, pagamentos, reembolsos, histórico e saldo. */
export async function GET(_req: NextRequest, ctx: RouteContext<"/api/painel/pedidos/[id]">) {
  try {
    const { id } = await ctx.params;
    const pedido = await carregarPedido(id);
    if (!pedido) return NextResponse.json({ error: "Pedido não encontrado" }, { status: 404 });
    await exigirPermissaoApi(pedido.igreja_id, ["financeiro.ver", "eventos.vender", "loja.vender"]);
    return NextResponse.json(pedido);
  } catch (err) {
    return responderErro(err);
  }
}
