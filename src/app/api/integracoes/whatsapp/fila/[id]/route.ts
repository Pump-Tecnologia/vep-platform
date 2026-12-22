import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { bearerValido } from "@/lib/cron";

const schema = z.object({
  status: z.enum(["enviado", "falhou"]),
  erro: z.string().max(1000).optional(),
});

/** n8n confirma o envio (ou a falha). Falha volta pra fila até 3 tentativas. */
export async function POST(req: NextRequest, ctx: RouteContext<"/api/integracoes/whatsapp/fila/[id]">) {
  if (!bearerValido(req, process.env.WHATSAPP_FILA_TOKEN)) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  const { id } = await ctx.params;
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success || !/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Dados inválidos" }, { status: 400 });

  const db = supabaseAdmin();
  const { data: m } = await db.from("fila_whatsapp").select("tentativas, status").eq("id", id).maybeSingle();
  if (!m) return NextResponse.json({ error: "Mensagem não encontrada" }, { status: 404 });

  const agora = new Date();
  const patch =
    parsed.data.status === "enviado"
      ? { status: "enviado", enviado_em: agora.toISOString(), erro: null }
      : m.tentativas >= 3
        ? { status: "falhou", erro: parsed.data.erro ?? null }
        : { status: "pendente", reservado_em: null, erro: parsed.data.erro ?? null, agendado_para: new Date(agora.getTime() + 30 * 6e4).toISOString() };
  await db.from("fila_whatsapp").update(patch).eq("id", id);
  return NextResponse.json({ ok: true, status: patch.status });
}
