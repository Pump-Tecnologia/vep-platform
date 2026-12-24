import "server-only";
import type { Usuario } from "@/lib/auth";
import { pode } from "@/lib/permissoes";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { estruturasDe, filtroCelulas } from "./acesso";

/*
 * Leituras de cuidado e indicadores. Quem chama com ids de célula já conferiu o
 * alcance (celulasLideradas no app, escopoNaCelula no painel).
 */

export type Faltoso = { pessoaId: string; nome: string; celulaId: string; faltas: number; ultimaPresenca: string | null; whatsapp: string | null };

/** Quem está sumindo, do mais ausente pro menos, com a mensagem pronta pro WhatsApp. */
export async function faltosos(celulas: string[], minimo = 2): Promise<Faltoso[]> {
  if (!celulas.length) return [];
  const { data, error } = await supabaseAdmin()
    .from("celula_faltosos")
    .select("pessoa_id, nome, telefone, celula_id, faltas, ultima_presenca")
    .in("celula_id", celulas)
    .gte("faltas", minimo)
    .order("faltas", { ascending: false })
    .order("nome");
  if (error) throw error;
  return data.map((f) => ({
    pessoaId: f.pessoa_id,
    nome: f.nome,
    celulaId: f.celula_id,
    faltas: f.faltas,
    ultimaPresenca: f.ultima_presenca,
    whatsapp: f.telefone && `https://wa.me/55${f.telefone}?text=${encodeURIComponent(`Oi, ${f.nome.trim().split(/\s+/)[0]}! Sentimos sua falta na célula. Está tudo bem?`)}`,
  }));
}

export type Celebracao = { pessoa_id: string; nome: string; telefone: string | null; tipo: "aniversario" | "tempo_celula" | "trilha"; data: string; detalhe: string };

/** O que a célula tem pra celebrar nos próximos 7 dias. */
export async function celebracoes(celulaId: string): Promise<Celebracao[]> {
  const { data, error } = await supabaseAdmin().rpc("celebracoes_celula", { p_celula: celulaId });
  if (error) throw error;
  return data;
}

/** Pedido de oração do relatório, ou null se não tem ou a pessoa não pode ler. Mesma regra de le_oracao() no banco. */
export async function oracaoDoEncontro(u: Usuario, encontroId: string): Promise<string | null> {
  const db = supabaseAdmin();
  const { data } = await db.from("encontro_oracoes").select("texto, autor_id, encontros(celula_id, celulas(igreja_id, estrutura_id))").eq("encontro_id", encontroId).maybeSingle();
  if (!data) return null;
  const { celula_id, celulas: c } = data.encontros as unknown as { celula_id: string; celulas: { igreja_id: string; estrutura_id: string } };
  if (data.autor_id === u.pessoaId || pode(u.permissoes, c.igreja_id, "pessoas.cuidar") || (await estruturasDe(u.pessoaId)).includes(c.estrutura_id)) return data.texto;
  const { data: lider } = await db.from("celula_participantes").select("id").eq("celula_id", celula_id).eq("pessoa_id", u.pessoaId).eq("funcao", "lider").is("ate", null).maybeSingle();
  return lider ? data.texto : null;
}

export type Termometro = {
  celula_id: string; nome: string; cor: "verde" | "amarelo" | "vermelho" | null; sinais: number;
  presenca_pct: number | null; relatorios_pct: number | null; visitantes: number; em_treinamento: number;
  presenca_ok: boolean; relatorios_ok: boolean; visitantes_ok: boolean; treinamento_ok: boolean;
};

/** Termômetro das células que a pessoa enxerga no painel, das que mais precisam de ajuda pras melhores. */
export async function termometro(u: Usuario, igrejas?: string[]): Promise<Termometro[]> {
  const filtro = await filtroCelulas(u, igrejas);
  if (!filtro) return [];
  const { data, error } = await supabaseAdmin().from("celulas_termometro").select("*").or(filtro).order("sinais").order("nome");
  if (error) throw error;
  return data;
}

export type Comparativo = {
  chave: string | null; grupo: string; celulas: number; membros: number; membros_antes: number; media_presentes: number | null;
  visitantes: number; decisoes: number; verdes: number; amarelas: number; vermelhas: number;
};

export async function comparativo(u: Usuario, por: "rede" | "regiao" | "dia", igrejas?: string[]): Promise<Comparativo[]> {
  const filtro = await filtroCelulas(u, igrejas);
  if (!filtro) return [];
  const db = supabaseAdmin();
  const { data: celulas, error } = await db.from("celulas").select("id").eq("status", "ativa").or(filtro);
  if (error) throw error;
  const { data, error: falhou } = await db.rpc("comparar_celulas", { p_celulas: celulas.map((c) => c.id), p_por: por });
  if (falhou) throw falhou;
  return data;
}
