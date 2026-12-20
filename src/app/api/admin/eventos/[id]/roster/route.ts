import { NextResponse, type NextRequest } from "next/server";
import { eventoDaEquipe, exigirEquipeApi } from "@/lib/auth";
import { rosterDoEvento } from "@/lib/roster";
import { naoEncontrado, responderErro } from "@/lib/api";

/** Lista para o check-in baixar e funcionar offline. */
export async function GET(_req: NextRequest, ctx: RouteContext<"/api/admin/eventos/[id]/roster">) {
  try {
    const { id } = await ctx.params;
    const evento = await eventoDaEquipe(id);
    if (!evento) return naoEncontrado();
    await exigirEquipeApi(evento.igreja_id, ["checkin", "secretaria"]);
    const itens = await rosterDoEvento(id);
    return NextResponse.json({
      geradoEm: new Date().toISOString(),
      itens: itens
        .filter((i) => i.status !== "cancelada")
        .map(({ id, codigo, nome, cpf_final, tipo, status, onibus, quarto, menor, autorizacao, restricoes, checkin_em }) => ({
          id, codigo, nome, cpf_final, tipo, status, onibus, quarto, menor, autorizacao, restricoes, checkin_em,
        })),
    });
  } catch (err) {
    return responderErro(err);
  }
}
