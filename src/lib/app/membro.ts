import "server-only";
import { cache } from "react";
import { supabaseAdmin } from "@/lib/supabase/admin";

export interface IgrejaDoApp {
  id: string; nome: string; slug: string; organizacao_id: string; endereco: string | null; pix_chave: string | null; pix_nome: string | null;
  youtube_url: string | null; instagram_url: string | null; cidade: string | null;
}

/** Igrejas da pessoa: primeiro onde é membro, depois onde frequenta. A primeira é "a igreja dela" no app. */
export const minhasIgrejas = cache(async (pessoaId: string): Promise<IgrejaDoApp[]> => {
  const { data } = await supabaseAdmin()
    .from("vinculos")
    .select("status, desde, igrejas!inner(id, nome, slug, organizacao_id, endereco, pix_chave, pix_nome, youtube_url, instagram_url, cidade, ativa)")
    .eq("pessoa_id", pessoaId).eq("igrejas.ativa", true);
  const peso = { membro: 0, frequentador: 1, visitante: 2 } as Record<string, number>;
  return (data ?? []).sort((a, b) => peso[a.status] - peso[b.status] || a.desde.localeCompare(b.desde)).map((v) => v.igrejas as unknown as IgrejaDoApp);
});

export interface Dependente { id: string; nome: string; cpf: string | null; data_nascimento: string | null; sexo: "M" | "F" | null; parentesco: string }

/** Filhos e outros menores por quem a pessoa responde. */
export const dependentes = cache(async (pessoaId: string): Promise<Dependente[]> => {
  const { data } = await supabaseAdmin()
    .from("responsaveis").select("parentesco, pessoas!responsaveis_menor_id_fkey(id, nome, cpf, data_nascimento, sexo)").eq("responsavel_id", pessoaId);
  return (data ?? []).map((r) => ({ ...(r.pessoas as unknown as Omit<Dependente, "parentesco">), parentesco: r.parentesco })).sort((a, b) => a.nome.localeCompare(b.nome));
});

/** Avisos e lembretes que já chegaram e a pessoa ainda não abriu. */
export const naoLidas = cache(async (pessoaId: string) => {
  const { count } = await supabaseAdmin().from("notificacoes").select("id", { count: "exact", head: true })
    .eq("pessoa_id", pessoaId).is("lida_em", null).lte("agendada_para", new Date().toISOString());
  return count ?? 0;
});
