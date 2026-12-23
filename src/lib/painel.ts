import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { exigirLogin, type Usuario } from "@/lib/auth";
import { estruturasDe } from "@/lib/celulas/acesso";
import { AREAS, igrejasCom, pode, type AreaId, type Permissao } from "@/lib/permissoes";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const COOKIE_IGREJA = "painel_igreja";

/** Ministérios onde é líder ou auxiliar ativo (acesso automático, sem perfil). */
const ministeriosLiderados = cache(async (pessoaId: string): Promise<string[]> => {
  const { data } = await supabaseAdmin()
    .from("ministerio_membros")
    .select("ministerio_id")
    .eq("pessoa_id", pessoaId)
    .eq("status", "ativo")
    .in("funcao", ["lider", "auxiliar"]);
  return (data ?? []).map((m) => m.ministerio_id);
});

/** O que esta pessoa alcança no painel: perfis + liderança de rede e de ministério. */
export const acessoPainel = cache(async (u: Usuario) => {
  const [redes, ministerios] = await Promise.all([estruturasDe(u.pessoaId), ministeriosLiderados(u.pessoaId)]);
  const areas = new Set<AreaId>();
  for (const a of AREAS) {
    const perms = a.acoes.map((c) => `${a.id}.${c.id}`) as Permissao[];
    if (igrejasCom(u.permissoes, perms).length) areas.add(a.id);
  }
  // Quem só dá baixa (vendedor) chega no pedido pelo evento/loja, não pela área Financeiro
  if (!igrejasCom(u.permissoes, "financeiro.ver").length) areas.delete("financeiro");
  if (redes.length) areas.add("celulas");
  if (ministerios.length) areas.add("ministerios");
  return { areas, redes, ministerios };
});

/** Porteiro do painel: qualquer área liberada já entra. */
export async function exigirPainel() {
  const u = await exigirLogin();
  const acesso = await acessoPainel(u);
  if (!acesso.areas.size) notFound();
  return { u, ...acesso };
}

export async function exigirArea(area: AreaId) {
  const p = await exigirPainel();
  if (!p.areas.has(area)) notFound();
  return p;
}

/** Igrejas que aparecem no seletor do topo e qual está escolhida (null = todas). */
export const igrejasDoPainel = cache(async (u: Usuario) => {
  const ids = Object.keys(u.permissoes);
  const { data } = ids.length
    ? await supabaseAdmin().from("igrejas").select("id, nome, slug").in("id", ids).order("sede_id", { nullsFirst: true }).order("nome")
    : { data: [] };
  const lista = data ?? [];
  const escolhida = (await cookies()).get(COOKIE_IGREJA)?.value;
  return { lista, atual: lista.find((i) => i.id === escolhida) ?? null };
});

/** Ids pra filtrar listas: igrejas onde tem a permissão, respeitando o seletor do topo. */
export async function igrejasFiltradas(u: Usuario, quais: Permissao | Permissao[]) {
  const { atual } = await igrejasDoPainel(u);
  if (atual) return pode(u.permissoes, atual.id, quais) ? [atual.id] : [];
  return igrejasCom(u.permissoes, quais);
}
