import "server-only";
import { supabaseAdmin } from "@/lib/supabase/admin";

export type Escopo = "lider" | "supervisor";

/** Ids de estruturas (rede, supervisão...) que a pessoa lidera, com descendentes. */
export async function estruturasDe(pessoaId: string): Promise<string[]> {
  const db = supabaseAdmin();
  const { data: raizes } = await db.from("estruturas").select("id").eq("responsavel_id", pessoaId).eq("ativa", true);
  const todas = new Set((raizes ?? []).map((r) => r.id));
  let fronteira = [...todas];
  while (fronteira.length) {
    const { data: filhos } = await db.from("estruturas").select("id").in("pai_id", fronteira);
    fronteira = (filhos ?? []).map((f) => f.id).filter((id) => !todas.has(id));
    fronteira.forEach((id) => todas.add(id));
  }
  return [...todas];
}

/** Células que a pessoa lidera (líder, em treinamento, anfitrião) ou supervisiona. */
export async function celulasVisiveis(pessoaId: string): Promise<Map<string, Escopo>> {
  const db = supabaseAdmin();
  const [{ data: lidera }, estruturas] = await Promise.all([
    db
      .from("celula_participantes")
      .select("celula_id")
      .eq("pessoa_id", pessoaId)
      .is("ate", null)
      .in("funcao", ["lider", "lider_treinamento", "anfitriao"]),
    estruturasDe(pessoaId),
  ]);
  const mapa = new Map<string, Escopo>();
  if (estruturas.length) {
    const { data } = await db.from("celulas").select("id").in("estrutura_id", estruturas).neq("status", "encerrada");
    (data ?? []).forEach((c) => mapa.set(c.id, "supervisor"));
  }
  (lidera ?? []).forEach((c) => mapa.set(c.celula_id, "lider"));
  return mapa;
}

export async function escopoNaCelula(pessoaId: string, celulaId: string): Promise<Escopo | null> {
  return (await celulasVisiveis(pessoaId)).get(celulaId) ?? null;
}

/** Igrejas onde a pessoa é admin/secretaria (cadastro e publicação geral). */
export async function igrejasSecretaria(pessoaId: string): Promise<string[]> {
  const { data } = await supabaseAdmin()
    .from("papeis")
    .select("igreja_id")
    .eq("pessoa_id", pessoaId)
    .in("papel", ["admin", "secretaria"]);
  return [...new Set((data ?? []).map((p) => p.igreja_id))];
}

/** Pode publicar estudo / criar célula: secretaria da igreja ou responsável de alguma estrutura. */
export async function gestao(pessoaId: string) {
  const [igrejas, estruturas] = await Promise.all([igrejasSecretaria(pessoaId), estruturasDe(pessoaId)]);
  return { igrejas, estruturas, pode: igrejas.length > 0 || estruturas.length > 0 };
}

/** Estruturas onde a pessoa pode criar célula/estudo (as dela + todas das igrejas onde é secretaria). */
export async function estruturasGeridas(pessoaId: string) {
  const g = await gestao(pessoaId);
  const db = supabaseAdmin();
  const filtros = [
    g.estruturas.length ? `id.in.(${g.estruturas.join(",")})` : null,
    g.igrejas.length ? `igreja_id.in.(${g.igrejas.join(",")})` : null,
  ].filter(Boolean);
  if (!filtros.length) return [];
  const { data } = await db
    .from("estruturas")
    .select("id, igreja_id, nome, nivel, publico")
    .eq("ativa", true)
    .or(filtros.join(","))
    .order("nome");
  return data ?? [];
}

/** Acha a pessoa pelo telefone ou cria. Telefone só com dígitos (DDD + número). */
export async function pessoaPorTelefone(nome: string, telefone: string | null): Promise<string> {
  const db = supabaseAdmin();
  if (telefone) {
    const { data } = await db.from("pessoas").select("id").eq("telefone", telefone).limit(1).maybeSingle();
    if (data) return data.id;
  }
  const { data, error } = await db.from("pessoas").insert({ nome, telefone }).select("id").single();
  if (error) throw error;
  return data.id;
}
