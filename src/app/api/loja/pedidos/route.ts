import { NextResponse, type NextRequest } from "next/server";
import { contaLogada } from "@/lib/app/conta";
import { criarPedidoOnline, pedidoOnlineSchema, responderErroLoja } from "@/lib/loja/pedido";

/** Compra pública na loja da igreja. Preço e estoque são conferidos no banco. */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null);
    const parsed = pedidoOnlineSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: "Dados inválidos", campos: parsed.error.flatten() }, { status: 400 });
    const r = await criarPedidoOnline(parsed.data, (await contaLogada())?.pessoaId);
    return NextResponse.json(r, { status: 201 });
  } catch (err) {
    return responderErroLoja(err);
  }
}
