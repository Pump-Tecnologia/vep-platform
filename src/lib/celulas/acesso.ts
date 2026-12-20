import "server-only";
import { supabaseAdmin } from "@/lib/supabase/admin";

export type Escopo = "lider" | "supervisor";

/** Ids de estruturas (rede, supervisão...) que a pessoa lidera, com descendentes. */
async function estruturasDe(pessoaId: string): Promise<string[]> {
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
