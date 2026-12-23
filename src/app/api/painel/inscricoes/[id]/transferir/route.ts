import { NextResponse, type NextRequest } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { acaoNoPedido } from "@/lib/pedidos/rota";
import { transferenciaSchema, transferirInscricao } from "@/lib/pedidos/operacao";

/** Passa a vaga para outra pessoa (mesmo tipo de ingresso). */
export async function POST(req: NextRequest, ctx: RouteContext<"/api/painel/inscricoes/[id]/transferir">) {
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Inscrição não encontrada" }, { status: 404 });
  const { data } = await supabaseAdmin().from("inscricoes").select("pedido_id").eq("id", id).maybeSingle();
  if (!data) return NextResponse.json({ error: "Inscrição não encontrada" }, { status: 404 });
  return acaoNoPedido(req, data.pedido_id, "eventos.editar", transferenciaSchema, (d, u) => transferirInscricao(id, d, u.pessoaId));
}
