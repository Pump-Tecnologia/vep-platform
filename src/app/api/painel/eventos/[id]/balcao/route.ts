import { NextResponse, type NextRequest } from "next/server";
import { eventoDaEquipe, exigirPermissaoApi } from "@/lib/auth";
import { criarInscricao, inscricaoSchema } from "@/lib/inscricao";
import { naoEncontrado, responderErro } from "@/lib/api";

/** Venda presencial: mesma regra da inscrição online + dinheiro/maquininha. */
export async function POST(req: NextRequest, ctx: RouteContext<"/api/painel/eventos/[id]/balcao">) {
  try {
    const { id } = await ctx.params;
    const evento = await eventoDaEquipe(id);
    if (!evento) return naoEncontrado();
    const u = await exigirPermissaoApi(evento.igreja_id, "eventos.vender");

    const body = await req.json().catch(() => null);
    const parsed = inscricaoSchema.safeParse({ ...body, evento_slug: evento.slug });
    if (!parsed.success) return NextResponse.json({ error: "Dados inválidos", campos: parsed.error.flatten() }, { status: 400 });

    const r = await criarInscricao(parsed.data, { origem: "balcao", vendedorId: u.pessoaId });
    return NextResponse.json(r, { status: 201 });
  } catch (err) {
    return responderErro(err);
  }
}
