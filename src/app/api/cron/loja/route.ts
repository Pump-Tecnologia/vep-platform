import { NextResponse, type NextRequest } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { supabaseAdmin } from "@/lib/supabase/admin";

function autorizado(req: NextRequest) {
  const segredo = process.env.CRON_SECRET;
  const enviado = req.headers.get("authorization") ?? "";
  const esperado = `Bearer ${segredo}`;
  return !!segredo && enviado.length === esperado.length && timingSafeEqual(Buffer.from(enviado), Buffer.from(esperado));
}

/** Expira pedidos da loja não pagos e devolve o estoque. Rodar a cada 15 min (n8n/cron). */
export async function POST(req: NextRequest) {
  if (!autorizado(req)) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  const { data, error } = await supabaseAdmin().rpc("expirar_pedidos_loja");
  if (error) {
    console.error(error);
    return NextResponse.json({ error: "Falha ao expirar pedidos" }, { status: 500 });
  }
  return NextResponse.json({ expirados: data });
}
