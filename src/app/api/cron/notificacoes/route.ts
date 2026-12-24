import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { enviarPendentes } from "@/lib/push/servidor";

/**
 * Chamado a cada 5 min (n8n, cron da Vercel ou pg_cron + pg_net) com
 * Authorization: Bearer CRON_SECRET. Gera os lembretes de células,
 * discipulado, escola e eventos e envia o push de tudo que venceu.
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
  const gerados: Record<string, number> = {};
  for (const fn of ["gerar_lembretes_celulas", "gerar_lembretes_discipulado", "gerar_lembretes_escola", "gerar_lembretes_atividades", "gerar_lembretes_eventos", "gerar_avisos_evento", "gerar_lembretes_ligacoes"] as const) {
    const { data, error } = await db.rpc(fn);
    if (error) return NextResponse.json({ error: `${fn}: ${error.message}` }, { status: 500 });
    gerados[fn] = data as number;
  }
  const envio = await enviarPendentes();
  return NextResponse.json({ gerados, ...envio });
}

export const GET = rodar;
export const POST = rodar;
