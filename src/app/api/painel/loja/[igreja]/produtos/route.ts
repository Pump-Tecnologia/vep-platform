import { NextResponse, type NextRequest } from "next/server";
import { exigirPermissaoApi } from "@/lib/auth";
import { igrejaPorId, produtoSchema, salvarProduto } from "@/lib/loja/catalogo";
import { responderErroLoja } from "@/lib/loja/pedido";

export async function POST(req: NextRequest, ctx: RouteContext<"/api/painel/loja/[igreja]/produtos">) {
  try {
    const { igreja } = await ctx.params;
    if (!(await igrejaPorId(igreja))) return NextResponse.json({ error: "Igreja não encontrada" }, { status: 404 });
    await exigirPermissaoApi(igreja, "loja.produtos");
    const parsed = produtoSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: "Dados inválidos", campos: parsed.error.flatten() }, { status: 400 });
    const id = await salvarProduto(igreja, parsed.data);
    return NextResponse.json({ id }, { status: 201 });
  } catch (err) {
    return responderErroLoja(err);
  }
}
