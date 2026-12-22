import { NextResponse, type NextRequest } from "next/server";
import Papa from "papaparse";
import { eventoDaEquipe, exigirPermissaoApi } from "@/lib/auth";
import { rosterDoEvento } from "@/lib/roster";
import { naoEncontrado, responderErro } from "@/lib/api";

export async function GET(_req: NextRequest, ctx: RouteContext<"/api/painel/eventos/[id]/export">) {
  try {
    const { id } = await ctx.params;
    const evento = await eventoDaEquipe(id);
    if (!evento) return naoEncontrado();
    await exigirPermissaoApi(evento.igreja_id, ["eventos.editar", "financeiro.ver"]);
    const itens = await rosterDoEvento(id);
    const csv = Papa.unparse(
      itens.map((i) => ({
        Nome: i.nome,
        Telefone: i.telefone ?? "",
        Tipo: i.tipo,
        Status: i.status,
        Origem: i.origem,
        Forma: i.forma ?? "",
        Valor: (i.valor_centavos / 100).toFixed(2).replace(".", ","),
        Onibus: i.onibus ?? "",
        Quarto: i.quarto ?? "",
        Menor: i.menor ? "sim" : "",
        Autorizacao: i.menor ? (i.autorizacao ? "ok" : "pendente") : "",
        Restricoes: i.restricoes ?? "",
        Checkin: i.checkin_em ?? "",
      })),
      { delimiter: ";" },
    );
    return new NextResponse("\uFEFF" + csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${evento.slug}-inscricoes.csv"`,
      },
    });
  } catch (err) {
    return responderErro(err);
  }
}
