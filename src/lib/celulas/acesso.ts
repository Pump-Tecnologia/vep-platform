import "server-only";
import { cache } from "react";
import type { Usuario } from "@/lib/auth";
import { igrejasCom, pode, type Permissao } from "@/lib/permissoes";
import { supabaseAdmin } from "@/lib/supabase/admin";

export type Escopo = "lider" | "supervisor" | "leitura";

/** Ids de estruturas (rede, supervisão...) que a pessoa lidera, com descendentes. */
export const estruturasDe = cache(async (pessoaId: string): Promise<string[]> => {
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
});

/** Células que a pessoa toca no dia a dia: líder, líder em treinamento ou anfitrião. É o que aparece no app. */
export const celulasLideradas = cache(async (pessoaId: string): Promise<string[]> => {
  const { data } = await supabaseAdmin()
    .from("celula_participantes")
    .select("celula_id")
    .eq("pessoa_id", pessoaId)
    .is("ate", null)
    .in("funcao", ["lider", "lider_treinamento", "anfitriao"]);
  return (data ?? []).map((c) => c.celula_id);
});

/**
 * Filtro das células que a pessoa enxerga no painel: as da rede/supervisão dela
 * mais as das igrejas do perfil. Serve pra qualquer tabela/view com estrutura_id
 * e igreja_id (celulas, celulas_indicadores, saude_lideres_treinamento).
 * null = não enxerga nenhuma.
 */
export async function filtroCelulas(u: Usuario, igrejas = igrejasCom(u.permissoes, ["celulas.ver", "celulas.editar"])) {
  const estruturas = await estruturasDe(u.pessoaId);
  const partes = [
    estruturas.length ? `estrutura_id.in.(${estruturas.join(",")})` : null,
    igrejas.length ? `igreja_id.in.(${igrejas.join(",")})` : null,
  ].filter(Boolean);
  return partes.length ? partes.join(",") : null;
}

/** Alcance no painel sobre UMA célula. "leitura" = perfil só com celulas.ver. */
const alcanceNoPainel = cache(async (u: Usuario, celulaId: string): Promise<"supervisor" | "leitura" | null> => {
  const { data: c } = await supabaseAdmin().from("celulas").select("igreja_id, estrutura_id").eq("id", celulaId).maybeSingle();
  if (!c) return null;
  if (pode(u.permissoes, c.igreja_id, "celulas.editar") || (await estruturasDe(u.pessoaId)).includes(c.estrutura_id)) return "supervisor";
  return pode(u.permissoes, c.igreja_id, "celulas.ver") ? "leitura" : null;
});

/** Como a pessoa vê esta célula em cada ambiente. No app, só a própria liderança conta. */
export async function escopoNaCelula(u: Usuario, celulaId: string, ambiente: "app" | "painel"): Promise<Escopo | null> {
  if (ambiente === "app") return (await celulasLideradas(u.pessoaId)).includes(celulaId) ? "lider" : null;
  return alcanceNoPainel(u, celulaId);
}

/** Pode mudar algo na célula (relatório, pessoas, encontro)? Só leitura não pode. */
export async function editaCelula(u: Usuario, celulaId: string) {
  return (await celulasLideradas(u.pessoaId)).includes(celulaId) || (await supervisionaCelula(u, celulaId));
}

export async function supervisionaCelula(u: Usuario, celulaId: string) {
  return (await alcanceNoPainel(u, celulaId)) === "supervisor";
}

/** Onde pode publicar estudo: igrejas inteiras (perfil) e redes que lidera. */
export async function alcanceEstudos(u: Usuario) {
  const igrejas = igrejasCom(u.permissoes, "celulas.estudos");
  const estruturas = await estruturasDe(u.pessoaId);
  return { igrejas, estruturas, pode: igrejas.length > 0 || estruturas.length > 0 };
}

/** Redes e supervisões onde a pessoa pode criar célula ou publicar estudo. */
export async function estruturasGeridas(u: Usuario, permissao: Permissao = "celulas.editar") {
  const [minhas, igrejas] = [await estruturasDe(u.pessoaId), igrejasCom(u.permissoes, permissao)];
  const filtros = [
    minhas.length ? `id.in.(${minhas.join(",")})` : null,
    igrejas.length ? `igreja_id.in.(${igrejas.join(",")})` : null,
  ].filter(Boolean);
  if (!filtros.length) return [];
  const { data } = await supabaseAdmin()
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
