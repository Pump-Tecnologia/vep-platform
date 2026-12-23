import { NextResponse, type NextRequest } from "next/server";
import { exigirPermissaoApi } from "@/lib/auth";
import { igrejaPorId } from "@/lib/loja/catalogo";
import { criarPedidoBalcao, pedidoBalcaoSchema, responderErroLoja } from "@/lib/loja/pedido";

/** Venda no balcão (PDV). Dinheiro/maquininha confirmam na hora; PIX gera QR da Asaas. */
export async function POST(req: NextRequest, ctx: RouteContext<"/api/painel/loja/[igreja]/pdv">) {
  try {
    const { igreja } = await ctx.params;
    if (!(await igrejaPorId(igreja))) return NextResponse.json({ error: "Igreja não encontrada" }, { status: 404 });
    const u = await exigirPermissaoApi(igreja, "loja.vender");
    const parsed = pedidoBalcaoSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: "Dados inválidos", campos: parsed.error.flatten() }, { status: 400 });
    const r = await criarPedidoBalcao(igreja, u.pessoaId, parsed.data);
    return NextResponse.json(r, { status: 201 });
  } catch (err) {
    return responderErroLoja(err);
  }
}
