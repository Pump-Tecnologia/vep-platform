import "server-only";
import type { Usuario } from "@/lib/auth";
import { pode, TODAS_PERMISSOES } from "@/lib/permissoes";
import { supabaseAdmin } from "@/lib/supabase/admin";

export interface Perfil {
  id: string;
  organizacao_id: string;
  nome: string;
  descricao: string | null;
  acesso_total: boolean;
  permissoes: string[];
}

/** Organizações em que a pessoa é administradora geral (acesso total em todas as igrejas). Só ela mexe em perfis e cria igreja. */
export async function organizacoesQueAdministra(pessoaId: string): Promise<string[]> {
  const { data } = await supabaseAdmin()
    .from("acessos")
    .select("perfis!inner(organizacao_id, acesso_total)")
    .eq("pessoa_id", pessoaId)
    .is("igreja_id", null)
    .eq("perfis.acesso_total", true);
  return [...new Set((data ?? []).map((a) => (a.perfis as unknown as { organizacao_id: string }).organizacao_id))];
}

/**
 * Ninguém dá nem tira acesso maior que o próprio: precisa de config.acessos na
 * igreja e já ter ali tudo que o perfil dá. "Todas as igrejas" é só do administrador geral.
 */
export async function podeConceder(u: Usuario, perfil: Perfil, igrejaId: string | null) {
  if ((await organizacoesQueAdministra(u.pessoaId)).includes(perfil.organizacao_id)) return true;
  if (!igrejaId || !pode(u.permissoes, igrejaId, "config.acessos")) return false;
  const minhas = u.permissoes[igrejaId];
  if (minhas.includes("*")) return true;
  return !perfil.acesso_total && perfil.permissoes.every((p) => minhas.includes(p));
}

/** Pode criar login pra esta pessoa? Só se conseguiria dar cada acesso que ela já tem. */
export async function podeCriarLogin(u: Usuario, pessoaId: string) {
  const { data } = await supabaseAdmin().from("acessos").select("igreja_id, perfis(*)").eq("pessoa_id", pessoaId);
  for (const a of data ?? []) if (!(await podeConceder(u, a.perfis as unknown as Perfil, a.igreja_id))) return false;
  return true;
}

export const permissoesValidas = (lista: string[]) => lista.filter((p) => (TODAS_PERMISSOES as string[]).includes(p));
