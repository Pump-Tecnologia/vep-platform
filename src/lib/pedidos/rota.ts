import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import type { z } from "zod";
import { exigirPermissaoApi, type Usuario } from "@/lib/auth";
import type { Permissao } from "@/lib/permissoes";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { responderErro } from "@/lib/api";

/**
 * Esqueleto das ações de equipe sobre um pedido: confere o id, a permissão na
 * igreja do pedido, valida o corpo e devolve erro padronizado.
 */
export async function acaoNoPedido<S extends z.ZodType>(
  req: NextRequest,
  pedidoId: string,
  permissoes: Permissao | Permissao[],
  schema: S,
  fazer: (dados: z.infer<S>, u: Usuario) => Promise<unknown>,
) {
  try {
    if (!/^[0-9a-f-]{36}$/i.test(pedidoId)) return NextResponse.json({ error: "Pedido não encontrado" }, { status: 404 });
    const { data: pedido } = await supabaseAdmin().from("pedidos").select("igreja_id").eq("id", pedidoId).maybeSingle();
    if (!pedido) return NextResponse.json({ error: "Pedido não encontrado" }, { status: 404 });
    const u = await exigirPermissaoApi(pedido.igreja_id, permissoes);
    const parsed = schema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Dados inválidos" }, { status: 400 });
    }
    return NextResponse.json(await fazer(parsed.data, u));
  } catch (err) {
    return responderErro(err);
  }
}
