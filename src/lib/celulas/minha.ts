import "server-only";
import { cache } from "react";
import type { Usuario } from "@/lib/auth";
import { minhasIgrejas } from "@/lib/app/membro";
import { pode } from "@/lib/permissoes";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { estruturasDe } from "./acesso";

/* O que o integrante vê: a célula dele e a rede dela. Outras redes e células não saem daqui. */

type No = { id: string; nome: string; publico: string | null; cor: string | null; capa_url: string | null };

/** Da supervisão até a rede, que é o topo. */
async function caminhoAteARede(estrutura: string | null) {
  const caminho: No[] = [];
  for (let id = estrutura; id && caminho.length < 20; ) {
    const { data: e, error } = await supabaseAdmin().from("estruturas").select("id, nome, publico, pai_id, cor, capa_url").eq("id", id).maybeSingle();
    if (error) throw error;
    if (!e) break;
    caminho.push({ id: e.id, nome: e.nome, publico: e.publico, cor: e.cor, capa_url: e.capa_url });
    id = e.pai_id;
  }
  return caminho;
}

/** A rede de uma célula: é dela a cor e a imagem que a célula usa. */
export const redeDaCelula = async (estrutura: string | null) => (await caminhoAteARede(estrutura)).at(-1) ?? null;

export const minhaCelula = cache(async (pessoaId: string) => {
  const db = supabaseAdmin();
  const { data: p, error } = await db
    .from("celula_participantes")
    .select("funcao, desde, celulas(id, nome, versao, igreja_id, estrutura_id, dia_semana, horario, fuso, bairro, cidade)")
    .eq("pessoa_id", pessoaId)
    .is("ate", null)
    .maybeSingle();
  if (error) throw error;
  if (!p) return null;
  const celula = p.celulas as unknown as {
    id: string; nome: string; versao: number | null; igreja_id: string; estrutura_id: string | null; dia_semana: number; horario: string; fuso: string; bairro: string | null; cidade: string | null;
  };
  const caminho = await caminhoAteARede(celula.estrutura_id);
  return { funcao: p.funcao as string, desde: p.desde as string, celula, rede: caminho.at(-1) ?? null, caminho: caminho.map((n) => n.id) };
});

/** Estudo publicado, se for da igreja toda ou da rede da pessoa (ou se ela cuida dele no painel). */
export async function estudoVisivel(u: Usuario, id: string) {
  const { data: e, error } = await supabaseAdmin()
    .from("estudos")
    .select("titulo, texto, arquivo_url, semana, igreja_id, estrutura_id")
    .eq("id", id)
    .eq("publicado", true)
    .maybeSingle();
  if (error) throw error;
  if (!e) return null;
  if (pode(u.permissoes, e.igreja_id, ["celulas.ver", "celulas.estudos"])) return e;
  const minha = await minhaCelula(u.pessoaId);
  if (!e.estrutura_id) return minha?.celula.igreja_id === e.igreja_id || (await minhasIgrejas(u.pessoaId)).some((i) => i.id === e.igreja_id) ? e : null;
  return minha?.caminho.includes(e.estrutura_id) || (await estruturasDe(u.pessoaId)).includes(e.estrutura_id) ? e : null;
}
