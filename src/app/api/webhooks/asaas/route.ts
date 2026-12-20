import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { reaisParaCentavos, type AsaasPayment } from "@/lib/asaas/client";

/**
 * Webhook da Asaas. ÚNICA porta que marca pagamento como pago.
 * Configurar no painel Asaas: URL /api/webhooks/asaas + token = ASAAS_WEBHOOK_TOKEN.
 */

const MAPA: Record<string, "confirmado" | "recebido" | "vencido" | "reembolsado" | "cancelado"> = {
  PAYMENT_CONFIRMED: "confirmado",
  PAYMENT_RECEIVED: "recebido",
  PAYMENT_RECEIVED_IN_CASH: "recebido",
  PAYMENT_OVERDUE: "vencido",
  PAYMENT_REFUNDED: "reembolsado",
  PAYMENT_DELETED: "cancelado",
};

function tokenValido(recebido: string | null) {
  const esperado = process.env.ASAAS_WEBHOOK_TOKEN;
  if (!esperado || !recebido) return false;
  const a = Buffer.from(recebido);
  const b = Buffer.from(esperado);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(req: NextRequest) {
  if (!tokenValido(req.headers.get("asaas-access-token"))) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const body = (await req.json()) as { id?: string; event: string; payment?: AsaasPayment };
  const db = supabaseAdmin();
  const eventoId = body.id ?? `${body.event}:${body.payment?.id}`;

  // Idempotência: Asaas reenvia eventos; o mesmo id só é processado uma vez
  const { error: eDup } = await db.from("asaas_webhook_eventos").insert({
    id: eventoId,
    evento: body.event,
    payment_id: body.payment?.id ?? null,
    payload: body,
  });
  if (eDup?.code === "23505") {
    const { data: anterior } = await db
      .from("asaas_webhook_eventos")
      .select("processado_em")
      .eq("id", eventoId)
      .single();
    if (anterior?.processado_em) return NextResponse.json({ ok: true, duplicado: true });
  } else if (eDup) {
    return NextResponse.json({ error: "falha ao registrar" }, { status: 500 });
  }

  const status = MAPA[body.event];
  if (!status || !body.payment) {
    await db.from("asaas_webhook_eventos").update({ processado_em: new Date().toISOString() }).eq("id", eventoId);
    return NextResponse.json({ ok: true, ignorado: true });
  }

  try {
    await processar(db, body.payment, status);
    await db.from("asaas_webhook_eventos").update({ processado_em: new Date().toISOString(), erro: null }).eq("id", eventoId);
    return NextResponse.json({ ok: true });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    await db.from("asaas_webhook_eventos").update({ erro: msg }).eq("id", eventoId);
    // 500 faz a Asaas tentar de novo
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

async function processar(
  db: ReturnType<typeof supabaseAdmin>,
  pay: AsaasPayment,
  status: (typeof MAPA)[string],
) {
  let { data: pg } = await db
    .from("pagamentos")
    .select("id, pedido_id")
    .eq("asaas_payment_id", pay.id)
    .maybeSingle();

  // Parcelas seguintes de um parcelamento chegam com outro payment id
  if (!pg && pay.installment) {
    const { data: base } = await db
      .from("pagamentos")
      .select("pedido_id, forma, asaas_customer_id")
      .eq("asaas_installment_id", pay.installment)
      .limit(1)
      .maybeSingle();
    if (base) {
      const { data: novo, error } = await db
        .from("pagamentos")
        .insert({
          pedido_id: base.pedido_id,
          gateway: "asaas",
          forma: base.forma,
          valor_centavos: reaisParaCentavos(pay.value),
          asaas_payment_id: pay.id,
          asaas_installment_id: pay.installment,
          asaas_customer_id: base.asaas_customer_id,
          invoice_url: pay.invoiceUrl ?? null,
          vencimento: pay.dueDate,
        })
        .select("id, pedido_id")
        .single();
      if (error) throw error;
      pg = novo;
    }
  }
  if (!pg) throw new Error(`Pagamento ${pay.id} não encontrado`);

  if (status === "confirmado" || status === "recebido") {
    const { error } = await db.rpc("confirmar_pagamento", {
      p_pagamento: pg.id,
      p_status: status,
      p_valor_liquido: pay.netValue != null ? reaisParaCentavos(pay.netValue) : null,
      p_pago_em: pay.confirmedDate ?? pay.paymentDate ?? new Date().toISOString(),
    });
    if (error) throw error;
    return;
  }

  await db.from("pagamentos").update({ status }).eq("id", pg.id);
  if (status === "reembolsado") {
    await db.rpc("estornar_pedido", { p_pedido: pg.pedido_id, p_status: "reembolsado" });
  }
  // Vencido/cancelado: o pedido segue pendente até expirar; a régua de recuperação
  // (WhatsApp) atua sobre pedidos pendentes. Não cancelamos inscrição aqui.
}
