import { NextResponse, type NextRequest } from "next/server";
import { eventoDaEquipe, exigirEquipeApi } from "@/lib/auth";
import { importacaoSchema, importarVendas } from "@/lib/importacao";
import { naoEncontrado, responderErro } from "@/lib/api";

export async function POST(req: NextRequest, ctx: RouteContext<"/api/admin/eventos/[id]/importar">) {
  try {
    const { id } = await ctx.params;
    const evento = await eventoDaEquipe(id);
    if (!evento) return naoEncontrado();
    const u = await exigirEquipeApi(evento.igreja_id, ["secretaria"]);

    const parsed = importacaoSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: "Dados inválidos", campos: parsed.error.flatten() }, { status: 400 });

    const r = await importarVendas(id, parsed.data.linhas, { simular: parsed.data.simular, usuarioId: u.pessoaId });
    return NextResponse.json(r);
  } catch (err) {
    return responderErro(err);
  }
}
