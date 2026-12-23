import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { exigirPermissaoApi } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { igrejaPorId } from "@/lib/loja/catalogo";
import { marcarEntregue, responderErroLoja } from "@/lib/loja/pedido";

const codigoSchema = z.string().trim().toUpperCase().regex(/^[0-9A-F]{6}$/);

async function pedidoPorCodigo(igrejaId: string, codigo: string) {
  const { data } = await supabaseAdmin()
    .from("pedidos")
    .select(
      "id, status, valor_centavos, codigo_retirada, created_at, pessoas!pedidos_comprador_id_fkey(nome, telefone), itens_pedido(id, quantidade, entregue_em, variacoes(nome, produtos(nome)))",
    )
    .eq("igreja_id", igrejaId)
    .eq("codigo_retirada", codigo)
    .maybeSingle();
  return data;
}

/** Busca pedido pelo código de retirada (digitado ou lido do QR). */
export async function GET(req: NextRequest, ctx: RouteContext<"/api/painel/loja/[igreja]/retirada">) {
  try {
    const { igreja } = await ctx.params;
    if (!(await igrejaPorId(igreja))) return NextResponse.json({ error: "Igreja não encontrada" }, { status: 404 });
    await exigirPermissaoApi(igreja, "loja.vender");
    const codigo = codigoSchema.safeParse(req.nextUrl.searchParams.get("codigo") ?? "");
    if (!codigo.success) return NextResponse.json({ error: "Código inválido" }, { status: 400 });
    const pedido = await pedidoPorCodigo(igreja, codigo.data);
    if (!pedido) return NextResponse.json({ error: "Pedido não encontrado" }, { status: 404 });
    return NextResponse.json(pedido);
  } catch (err) {
    return responderErroLoja(err);
  }
}

/** Marca o pedido como entregue. */
export async function POST(req: NextRequest, ctx: RouteContext<"/api/painel/loja/[igreja]/retirada">) {
  try {
    const { igreja } = await ctx.params;
    if (!(await igrejaPorId(igreja))) return NextResponse.json({ error: "Igreja não encontrada" }, { status: 404 });
    const u = await exigirPermissaoApi(igreja, "loja.vender");
    const body = await req.json().catch(() => null);
    const codigo = codigoSchema.safeParse(body?.codigo ?? "");
    if (!codigo.success) return NextResponse.json({ error: "Código inválido" }, { status: 400 });
    const pedido = await pedidoPorCodigo(igreja, codigo.data);
    if (!pedido) return NextResponse.json({ error: "Pedido não encontrado" }, { status: 404 });
    await marcarEntregue(pedido.id, u.pessoaId);
    return NextResponse.json(await pedidoPorCodigo(igreja, codigo.data));
  } catch (err) {
    return responderErroLoja(err);
  }
}
