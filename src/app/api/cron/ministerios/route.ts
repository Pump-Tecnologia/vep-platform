import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";

/**
 * Cron dos ministérios (a cada 15 min, junto com /api/cron/notificacoes):
 * gera a agenda fixa dos próximos 45 dias e enfileira os lembretes em
 * `notificacoes`. O envio do push é feito por /api/cron/notificacoes.
 * Authorization: Bearer CRON_SECRET.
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
  const { data: gerados, error } = await supabaseAdmin().rpc("gerar_lembretes_ministerios");
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ gerados });
}

export const GET = rodar;
export const POST = rodar;
