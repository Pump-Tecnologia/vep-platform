import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { enviarPendentes } from "@/lib/push/servidor";

/**
 * Chamado a cada 15 min (n8n, cron da Vercel ou pg_cron + pg_net) com
 * Authorization: Bearer CRON_SECRET. Gera os lembretes de células e
 * envia o push de tudo que venceu.
 */
function autorizado(req: NextRequest) {
  const esperado = process.env.CRON_SECRET;
  const recebido = req.headers.get("authorization")?.replace(/^Bearer /, "");
  if (!esperado || !recebido) return false;
  const a = Buffer.from(recebido);
  const b = Buffer.from(esperado);
  return a.length === b.length && timingSafeEqual(a, b);
}

async function rodar(req: NextRequest) {
  if (!autorizado(req)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const db = supabaseAdmin();
  const { data: gerados, error } = await db.rpc("gerar_lembretes_celulas");
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  const envio = await enviarPendentes();
  return NextResponse.json({ gerados, ...envio });
}

export const GET = rodar;
export const POST = rodar;
