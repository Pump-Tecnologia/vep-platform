import { NextResponse, type NextRequest } from "next/server";
import { eventoDaEquipe, exigirEquipeApi } from "@/lib/auth";
import { naoEncontrado, responderErro } from "@/lib/api";
import { ocupacaoDoEvento, quartosSchema, salvarQuartos } from "@/lib/quartos";

/** Quartos com ocupantes + quem ainda está sem quarto. */
export async function GET(_req: NextRequest, ctx: RouteContext<"/api/admin/eventos/[id]/quartos">) {
  try {
    const { id } = await ctx.params;
    const evento = await eventoDaEquipe(id);
    if (!evento) return naoEncontrado();
    await exigirEquipeApi(evento.igreja_id, ["secretaria", "checkin"]);
    return NextResponse.json(await ocupacaoDoEvento(id));
  } catch (err) {
    return responderErro(err);
  }
}

/** Substitui a lista de quartos (cria, edita, remove vazios). */
export async function PUT(req: NextRequest, ctx: RouteContext<"/api/admin/eventos/[id]/quartos">) {
  try {
    const { id } = await ctx.params;
    const evento = await eventoDaEquipe(id);
    if (!evento) return naoEncontrado();
    await exigirEquipeApi(evento.igreja_id, ["secretaria"]);
    const parsed = quartosSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Dados inválidos" }, { status: 400 });
    return NextResponse.json(await salvarQuartos(id, parsed.data));
  } catch (err) {
    return responderErro(err);
  }
}
