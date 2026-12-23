import { NextResponse, type NextRequest } from "next/server";
import { eventoDaEquipe, exigirPermissaoApi } from "@/lib/auth";
import { naoEncontrado, responderErro } from "@/lib/api";
import { alocacoesSchema, aplicarAlocacoes } from "@/lib/quartos";

/** Ajuste manual: [{ inscricao_id, quarto_id | null }]. */
export async function PATCH(req: NextRequest, ctx: RouteContext<"/api/painel/eventos/[id]/quartos/alocacoes">) {
  try {
    const { id } = await ctx.params;
    const evento = await eventoDaEquipe(id);
    if (!evento) return naoEncontrado();
    await exigirPermissaoApi(evento.igreja_id, "eventos.editar");
    const parsed = alocacoesSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: "Dados inválidos" }, { status: 400 });
    const erros = await aplicarAlocacoes(id, parsed.data.alocacoes);
    return NextResponse.json({ erros }, { status: erros.length ? 207 : 200 });
  } catch (err) {
    return responderErro(err);
  }
}
