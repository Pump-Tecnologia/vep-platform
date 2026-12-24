import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { eventoDaEquipe, exigirPermissaoApi } from "@/lib/auth";
import { refIdade } from "@/lib/datas";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { naoEncontrado, responderErro } from "@/lib/api";
import { idadeEm } from "@/lib/inscricao";

const TERMO_AUTORIZACAO_PRESENCIAL =
  "Autorização entregue/confirmada pelo responsável na chegada ao evento e conferida pela equipe de check-in.";

interface Insc {
  id: string;
  status: "pendente" | "confirmada" | "cancelada";
  pessoas: { data_nascimento: string | null };
  tipos_ingresso: { idade_max: number | null };
  autorizacoes_menor: { inscricao_id: string; conferida_em: string | null } | null;
}

const schema = z.object({
  checkins: z
    .array(
      z.object({
        client_id: z.guid(),
        inscricao_id: z.guid(),
        ponto: z.string().min(1).max(60).default("chegada"),
        feito_em: z.iso.datetime({ offset: true }),
        // Menor sem autorização no sistema: responsável assinou na chegada / estava presente
        autorizacao: z
          .object({
            responsavel_nome: z.string().trim().min(3).max(120),
            parentesco: z.string().trim().min(2).max(40),
            responsavel_cpf: z
              .string()
              .transform((s) => s.replace(/\D/g, ""))
              .refine((s) => s === "" || /^\d{11}$/.test(s))
              .optional(),
            responsavel_telefone: z.string().max(20).optional(),
          })
          .optional(),
        observacao: z.string().trim().max(300).optional(),
      }),
    )
    .min(1)
    .max(500),
});

/**
 * Recebe a fila de check-ins do celular (pode chegar atrasada, offline).
 * Idempotente por client_id; um check-in por pessoa por ponto.
 * O servidor é quem decide: cancelada, pendente ou menor sem autorização volta "bloqueado".
 */
export async function POST(req: NextRequest, ctx: RouteContext<"/api/painel/eventos/[id]/checkins">) {
  try {
    const { id } = await ctx.params;
    const evento = await eventoDaEquipe(id);
    if (!evento) return naoEncontrado();
    const u = await exigirPermissaoApi(evento.igreja_id, "eventos.checkin");

    const parsed = schema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: "Dados inválidos" }, { status: 400 });

    const db = supabaseAdmin();
    const ids = [...new Set(parsed.data.checkins.map((c) => c.inscricao_id))];
    const { data: inscricoes } = await db
      .from("inscricoes")
      .select("id, status, pessoas(data_nascimento), tipos_ingresso(idade_max), autorizacoes_menor(inscricao_id, conferida_em)")
      .eq("evento_id", id)
      .in("id", ids);
    const porId = new Map((inscricoes as unknown as Insc[] | null)?.map((i) => [i.id, i]) ?? []);
    const ref = refIdade(evento.inicio);

    type Status = "ok" | "repetido" | "invalido" | "bloqueado";
    const resultados: { client_id: string; status: Status; motivo?: string }[] = [];
    for (const c of parsed.data.checkins) {
      const insc = porId.get(c.inscricao_id);
      if (!insc) {
        resultados.push({ client_id: c.client_id, status: "invalido" });
        continue;
      }
      if (insc.status !== "confirmada") {
        resultados.push({
          client_id: c.client_id,
          status: "bloqueado",
          motivo: insc.status === "cancelada" ? "Inscrição cancelada" : "Pagamento pendente",
        });
        continue;
      }
      const nasc = insc.pessoas.data_nascimento;
      const menor = nasc ? idadeEm(nasc, ref) < evento.idade_maioridade : (insc.tipos_ingresso.idade_max ?? 99) < evento.idade_maioridade;
      if (menor && evento.exige_autorizacao_menor && !insc.autorizacoes_menor && !c.autorizacao) {
        resultados.push({ client_id: c.client_id, status: "bloqueado", motivo: "Menor sem autorização do responsável" });
        continue;
      }

      const { error } = await db.from("checkins").insert({
        client_id: c.client_id,
        inscricao_id: c.inscricao_id,
        ponto: c.ponto,
        feito_em: c.feito_em,
        feito_por: u.pessoaId,
        observacao: c.observacao ?? null,
      });
      const status: Status = !error ? "ok" : error.code === "23505" ? "repetido" : "invalido";
      resultados.push({ client_id: c.client_id, status });
      if (status !== "ok" || !menor) continue;

      // Autorização: registra a presencial ou marca a online como conferida
      if (!insc.autorizacoes_menor && c.autorizacao) {
        await db.from("autorizacoes_menor").insert({
          inscricao_id: c.inscricao_id,
          responsavel_nome: c.autorizacao.responsavel_nome,
          responsavel_cpf: c.autorizacao.responsavel_cpf || null,
          responsavel_telefone: c.autorizacao.responsavel_telefone ?? null,
          parentesco: c.autorizacao.parentesco,
          aceite_texto: TERMO_AUTORIZACAO_PRESENCIAL,
          origem: "presencial",
          registrada_por: u.pessoaId,
          assinado_em: c.feito_em,
          conferida_em: c.feito_em,
          conferida_por: u.pessoaId,
        });
      } else if (insc.autorizacoes_menor && !insc.autorizacoes_menor.conferida_em) {
        await db
          .from("autorizacoes_menor")
          .update({ conferida_em: c.feito_em, conferida_por: u.pessoaId })
          .eq("inscricao_id", c.inscricao_id);
      }
    }
    return NextResponse.json({ resultados });
  } catch (err) {
    return responderErro(err);
  }
}
