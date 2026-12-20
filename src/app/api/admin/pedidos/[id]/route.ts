import { NextResponse, type NextRequest } from "next/server";
import { exigirEquipeApi } from "@/lib/auth";
import { carregarPedido } from "@/lib/pedidos/operacao";
import { responderErro } from "@/lib/api";

/** Pedido completo: inscrições, pagamentos, reembolsos, histórico e saldo. */
export async function GET(_req: NextRequest, ctx: RouteContext<"/api/admin/pedidos/[id]">) {
  try {
    const { id } = await ctx.params;
    const pedido = await carregarPedido(id);
    if (!pedido) return NextResponse.json({ error: "Pedido não encontrado" }, { status: 404 });
    await exigirEquipeApi(pedido.igreja_id, ["secretaria", "financeiro", "vendedor"]);
    return NextResponse.json(pedido);
  } catch (err) {
    return responderErro(err);
  }
}
