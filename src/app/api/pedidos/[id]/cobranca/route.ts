import { NextResponse, type NextRequest } from "next/server";
import { cobrancaSchema, gerarNovaCobranca } from "@/lib/pedidos/operacao";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { responderErro } from "@/lib/api";

/**
 * O próprio comprador gera um novo PIX/boleto/cartão quando o anterior venceu
 * (link da página do pedido ou do WhatsApp). O id do pedido é o segredo do link.
 * Só funciona se não houver cobrança válida em aberto (evita spam na Asaas).
 */
export async function POST(req: NextRequest, ctx: RouteContext<"/api/pedidos/[id]/cobranca">) {
  try {
    const { id } = await ctx.params;
    if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Pedido não encontrado" }, { status: 404 });
    const db = supabaseAdmin();
    const { data: pedido } = await db.from("pedidos").select("status, origem").eq("id", id).maybeSingle();
    if (!pedido || pedido.origem !== "online") return NextResponse.json({ error: "Pedido não encontrado" }, { status: 404 });

    const hoje = new Date().toISOString().slice(0, 10);
    const { data: abertas } = await db
      .from("pagamentos")
      .select("id, vencimento, forma")
      .eq("pedido_id", id)
      .eq("gateway", "asaas")
      .eq("status", "pendente");
    const valida = (abertas ?? []).find((p) => p.vencimento && p.vencimento >= hoje);
    const parsed = cobrancaSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: "Dados inválidos" }, { status: 400 });
    if (valida && valida.forma === parsed.data.forma) {
      return NextResponse.json({ error: "Já existe uma cobrança válida para este pedido." }, { status: 409 });
    }
    // Freio contra abuso: no máximo 5 cobranças geradas pelo comprador por dia
    const { count } = await db
      .from("historico_pedido")
      .select("id", { count: "exact", head: true })
      .eq("pedido_id", id)
      .eq("acao", "nova_cobranca")
      .is("feito_por", null)
      .gte("created_at", new Date(Date.now() - 864e5).toISOString());
    if ((count ?? 0) >= 5) {
      return NextResponse.json({ error: "Muitas tentativas. Fale com a secretaria da igreja." }, { status: 429 });
    }
    return NextResponse.json(await gerarNovaCobranca(id, parsed.data, null));
  } catch (err) {
    return responderErro(err);
  }
}
