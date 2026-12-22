import { NextResponse, type NextRequest } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { bearerValido } from "@/lib/cron";
import { MODELOS, appUrl } from "@/lib/whatsapp";

/**
 * O n8n chama (POST, Authorization: Bearer WHATSAPP_FILA_TOKEN) para pegar as
 * mensagens que já podem sair. Cada uma volta com telefone (com 55) e texto
 * pronto. Depois de enviar, o n8n confirma em /api/integracoes/whatsapp/fila/{id}.
 * Mensagem reservada e não confirmada em 15 min volta para a fila.
 */
export async function POST(req: NextRequest) {
  if (!bearerValido(req, process.env.WHATSAPP_FILA_TOKEN)) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  const limite = Math.min(Math.max(Number(req.nextUrl.searchParams.get("limite")) || 50, 1), 200);
  const db = supabaseAdmin();

  const { data: reservadas, error } = await db.rpc("reservar_fila_whatsapp", { p_limite: limite });
  if (error) {
    console.error(error);
    return NextResponse.json({ error: "Falha ao ler a fila" }, { status: 500 });
  }
  const fila = (reservadas ?? []) as { id: string; pedido_id: string | null; telefone: string; modelo: string }[];

  const pedidoIds = fila.map((m) => m.pedido_id).filter(Boolean) as string[];
  const { data: pedidos } = pedidoIds.length
    ? await db
        .from("pedidos")
        .select("id, status, valor_centavos, expira_em, comprador:pessoas!pedidos_comprador_id_fkey(nome), inscricoes(eventos(nome))")
        .in("id", pedidoIds)
    : { data: [] };

  const mensagens = [];
  for (const m of fila) {
    const p = pedidos?.find((x) => x.id === m.pedido_id);
    const modelo = MODELOS[m.modelo];
    // Pagou/cancelou entre o agendamento e agora: não manda
    if (!p || p.status !== "pendente" || !modelo) {
      await db.from("fila_whatsapp").update({ status: "cancelado" }).eq("id", m.id);
      continue;
    }
    const comprador = p.comprador as unknown as { nome: string };
    const evento = (p.inscricoes as unknown as { eventos: { nome: string } }[])[0]?.eventos.nome ?? "evento";
    mensagens.push({
      id: m.id,
      telefone: m.telefone.startsWith("55") && m.telefone.length >= 12 ? m.telefone : `55${m.telefone}`,
      modelo: m.modelo,
      texto: modelo({
        nome: comprador.nome,
        evento,
        valor_centavos: p.valor_centavos,
        link: `${appUrl()}/pedido/${p.id}`,
        expira_em: p.expira_em,
      }),
    });
  }
  return NextResponse.json({ mensagens });
}
