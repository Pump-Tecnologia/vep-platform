import { NextResponse, type NextRequest } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { bearerValido } from "@/lib/cron";
import { cancelarCobrancasNaAsaas } from "@/lib/pedidos/operacao";

/**
 * Rotina dos eventos (n8n/cron a cada 15 min, Authorization: Bearer CRON_SECRET):
 * 1. expira pedidos online não pagos no prazo e libera as vagas;
 * 2. apaga na Asaas as cobranças canceladas aqui (eventos e loja);
 * 3. agenda os lembretes de WhatsApp dos pedidos pendentes.
 */
export async function POST(req: NextRequest) {
  if (!bearerValido(req, process.env.CRON_SECRET)) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  const db = supabaseAdmin();

  const { data: expirados, error } = await db.rpc("expirar_pedidos_eventos");
  if (error) {
    console.error(error);
    return NextResponse.json({ error: "Falha ao expirar pedidos" }, { status: 500 });
  }

  let asaas: { cancelados: number; falhas: string[] } = { cancelados: 0, falhas: [] };
  if (process.env.ASAAS_API_KEY) asaas = await cancelarCobrancasNaAsaas(db);

  const { data: lembretes, error: eL } = await db.rpc("agendar_lembretes_pagamento");
  if (eL) console.error(eL);

  return NextResponse.json({
    expirados,
    cobrancas_canceladas_na_asaas: asaas.cancelados,
    falhas_asaas: asaas.falhas.length,
    lembretes_agendados: lembretes ?? 0,
  });
}
