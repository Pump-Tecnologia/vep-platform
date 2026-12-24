import "server-only";
import { supabaseAdmin } from "@/lib/supabase/admin";
import type { OpcoesEvento } from "@/app/e/[slug]/inscricao-form";

interface EventoBase {
  id: string;
  slug: string;
  inicio: string | null;
  max_parcelas: number;
  idade_maioridade: number;
  exige_autorizacao_menor: boolean;
  tem_onibus: boolean;
  tem_hospedagem: boolean;
  alojamentos: ("barraca" | "quarto")[];
}

/** Lote vigente + preços + ônibus, no formato do formulário de inscrição. */
export async function opcoesDoEvento(evento: EventoBase) {
  const db = supabaseAdmin();
  const { data: lote } = await db
    .rpc("lote_vigente", { p_evento: evento.id })
    .maybeSingle<{ id: string | null; nome: string; fim: string }>();

  const [{ data: tipos }, { data: precos }, { data: onibus }] = await Promise.all([
    db.from("tipos_ingresso").select("id, nome, idade_min, idade_max").eq("evento_id", evento.id).order("ordem"),
    lote?.id
      ? db.from("precos").select("tipo_ingresso_id, valor_centavos").eq("lote_id", lote.id)
      : Promise.resolve({ data: [] as { tipo_ingresso_id: string; valor_centavos: number }[] }),
    db.from("onibus").select("id, nome, cidade_saida").eq("evento_id", evento.id).order("nome"),
  ]);

  const opcoes: OpcoesEvento = {
    slug: evento.slug,
    inicio: evento.inicio,
    maxParcelas: evento.max_parcelas,
    idadeMaioridade: evento.idade_maioridade,
    exigeAutorizacao: evento.exige_autorizacao_menor,
    tipos: (tipos ?? []).map((t) => ({
      ...t,
      valor: precos?.find((p) => p.tipo_ingresso_id === t.id)?.valor_centavos ?? null,
    })),
    onibus: evento.tem_onibus ? (onibus ?? []) : [],
    alojamentos: evento.tem_hospedagem ? evento.alojamentos : [],
  };
  return { lote: lote?.id ? lote : null, opcoes };
}
