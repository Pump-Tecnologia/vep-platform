import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { eventoDaEquipe, exigirEquipeApi } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { naoEncontrado, responderErro } from "@/lib/api";

const schema = z.object({
  checkins: z
    .array(
      z.object({
        client_id: z.guid(),
        inscricao_id: z.guid(),
        ponto: z.string().min(1).max(60).default("chegada"),
        feito_em: z.iso.datetime({ offset: true }),
      }),
    )
    .min(1)
    .max(500),
});

/**
 * Recebe a fila de check-ins do celular (pode chegar atrasada, offline).
 * Idempotente por client_id; um check-in por pessoa por ponto.
 */
export async function POST(req: NextRequest, ctx: RouteContext<"/api/admin/eventos/[id]/checkins">) {
  try {
    const { id } = await ctx.params;
    const evento = await eventoDaEquipe(id);
    if (!evento) return naoEncontrado();
    const u = await exigirEquipeApi(evento.igreja_id, ["checkin", "secretaria"]);

    const parsed = schema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: "Dados inválidos" }, { status: 400 });

    const db = supabaseAdmin();
    const ids = [...new Set(parsed.data.checkins.map((c) => c.inscricao_id))];
    const { data: validas } = await db.from("inscricoes").select("id").eq("evento_id", id).in("id", ids);
    const ok = new Set((validas ?? []).map((v) => v.id));

    const resultados: { client_id: string; status: "ok" | "repetido" | "invalido" }[] = [];
    for (const c of parsed.data.checkins) {
      if (!ok.has(c.inscricao_id)) {
        resultados.push({ client_id: c.client_id, status: "invalido" });
        continue;
      }
      const { error } = await db.from("checkins").insert({
        client_id: c.client_id,
        inscricao_id: c.inscricao_id,
        ponto: c.ponto,
        feito_em: c.feito_em,
        feito_por: u.pessoaId,
      });
      resultados.push({ client_id: c.client_id, status: !error ? "ok" : error.code === "23505" ? "repetido" : "invalido" });
    }
    return NextResponse.json({ resultados });
  } catch (err) {
    return responderErro(err);
  }
}
