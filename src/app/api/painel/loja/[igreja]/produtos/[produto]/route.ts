import { NextResponse, type NextRequest } from "next/server";
import { exigirPermissaoApi } from "@/lib/auth";
import { igrejaPorId, produtoSchema, salvarProduto } from "@/lib/loja/catalogo";
import { responderErroLoja } from "@/lib/loja/pedido";

export async function PUT(req: NextRequest, ctx: RouteContext<"/api/painel/loja/[igreja]/produtos/[produto]">) {
  try {
    const { igreja, produto } = await ctx.params;
    if (!(await igrejaPorId(igreja)) || !/^[0-9a-f-]{36}$/i.test(produto)) {
      return NextResponse.json({ error: "Produto não encontrado" }, { status: 404 });
    }
    await exigirPermissaoApi(igreja, "loja.produtos");
    const parsed = produtoSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: "Dados inválidos", campos: parsed.error.flatten() }, { status: 400 });
    const id = await salvarProduto(igreja, parsed.data, produto);
    if (!id) return NextResponse.json({ error: "Produto não encontrado" }, { status: 404 });
    return NextResponse.json({ id });
  } catch (err) {
    return responderErroLoja(err);
  }
}
