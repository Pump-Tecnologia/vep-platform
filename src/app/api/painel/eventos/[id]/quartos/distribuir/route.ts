import { NextResponse, type NextRequest } from "next/server";
import { eventoDaEquipe, exigirPermissaoApi } from "@/lib/auth";
import { naoEncontrado, responderErro } from "@/lib/api";
import { distribuicaoSchema, distribuir } from "@/lib/quartos";

/** Distribuição automática de quem está sem quarto. aplicar=false só simula. */
export async function POST(req: NextRequest, ctx: RouteContext<"/api/painel/eventos/[id]/quartos/distribuir">) {
  try {
    const { id } = await ctx.params;
    const evento = await eventoDaEquipe(id);
    if (!evento) return naoEncontrado();
    await exigirPermissaoApi(evento.igreja_id, "eventos.editar");
    const parsed = distribuicaoSchema.safeParse((await req.json().catch(() => null)) ?? {});
    if (!parsed.success) return NextResponse.json({ error: "Dados inválidos" }, { status: 400 });
    return NextResponse.json(await distribuir(id, parsed.data));
  } catch (err) {
    return responderErro(err);
  }
}
