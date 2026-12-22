import { NextResponse, type NextRequest } from "next/server";
import { eventoDaEquipe, exigirEquipeApi } from "@/lib/auth";
import { configSchema, ConfigError, salvarConfig } from "@/lib/evento-config";
import { naoEncontrado, responderErro } from "@/lib/api";

/** Salva a configuração completa de um evento existente. */
export async function PUT(req: NextRequest, ctx: RouteContext<"/api/admin/eventos/[id]">) {
  try {
    const { id } = await ctx.params;
    const evento = await eventoDaEquipe(id);
    if (!evento) return naoEncontrado();
    await exigirEquipeApi(evento.igreja_id, ["secretaria"]);
    const parsed = configSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Dados inválidos" }, { status: 400 });
    await salvarConfig(parsed.data, id);
    return NextResponse.json({ id });
  } catch (err) {
    if (err instanceof ConfigError) return NextResponse.json({ error: err.message }, { status: 422 });
    return responderErro(err);
  }
}
