"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { usuarioAtual } from "@/lib/auth";
import { corIdentidade, imagemIdentidade } from "@/lib/identidade";
import { etiquetaPessoa, pessoaDaBusca } from "@/lib/pessoas";
import { igrejasCom, pode } from "@/lib/permissoes";
import { supabaseAdmin } from "@/lib/supabase/admin";

export type Resultado = { ok: boolean; erro?: string } | null;

const Rede = z.object({
  id: z.guid().nullable(),
  igrejaId: z.guid(),
  paiId: z.guid().nullable(),
  nome: z.string().trim().min(2, "Dê um nome").max(120),
  publico: z.string().trim().max(60).nullable(),
  responsavel: z.string().trim().max(120).nullable(),
  cor: corIdentidade,
  capa_url: imagemIdentidade,
});
const ou = (v: FormDataEntryValue | null) => String(v ?? "").trim() || null;

/**
 * Cria ou edita rede/supervisão. Trocar o responsável troca quem enxerga essa
 * parte no painel, por isso exige celulas.editar na igreja (líder de rede não edita).
 */
export async function salvarRede(_: Resultado, fd: FormData): Promise<Resultado> {
  const u = await usuarioAtual();
  if (!u) return { ok: false, erro: "Faça login de novo." };
  const r = Rede.safeParse({
    id: ou(fd.get("id")), igrejaId: fd.get("igreja"), paiId: ou(fd.get("pai")), nome: fd.get("nome"),
    publico: ou(fd.get("publico")), responsavel: ou(fd.get("responsavel")),
    cor: ou(fd.get("cor")), capa_url: ou(fd.get("capa_url")),
  });
  if (!r.success) return { ok: false, erro: r.error.issues[0]?.message };
  const d = r.data;
  const db = supabaseAdmin();
  let responsavelId: string | null = null;
  let mantem = false;
  if (d.id) {
    const { data: atual } = await db.from("estruturas").select("igreja_id, pai_id, responsavel_id, responsavel:pessoas(nome, telefone)").eq("id", d.id).maybeSingle();
    if (!atual) return { ok: false, erro: "Rede não encontrada." };
    d.igrejaId = atual.igreja_id; // a rede não muda de igreja nem de lugar na árvore por aqui
    d.paiId = atual.pai_id;
    const resp = atual.responsavel as unknown as { nome: string; telefone: string | null } | null;
    mantem = !!resp && etiquetaPessoa(resp) === d.responsavel;
    if (mantem) responsavelId = atual.responsavel_id;
  }
  if (!pode(u.permissoes, d.igrejaId, "celulas.editar")) return { ok: false, erro: "Sem permissão nesta igreja." };
  if (d.paiId && !d.id) {
    const { data: pai } = await db.from("estruturas").select("igreja_id").eq("id", d.paiId).maybeSingle();
    if (pai?.igreja_id !== d.igrejaId) return { ok: false, erro: "A rede de cima é de outra igreja." };
  }
  if (d.responsavel && !mantem) {
    const achada = await pessoaDaBusca(d.responsavel, igrejasCom(u.permissoes, "celulas.editar"));
    if ("erro" in achada) return { ok: false, erro: achada.erro };
    responsavelId = achada.id;
  }
  // Só a rede do topo tem cor e imagem
  const identidade = d.paiId ? {} : { cor: d.cor, capa_url: d.capa_url };
  const { error } = d.id
    ? await db.from("estruturas").update({ nome: d.nome, publico: d.publico, responsavel_id: responsavelId, ...identidade }).eq("id", d.id)
    : await db.from("estruturas").insert({
        igreja_id: d.igrejaId, pai_id: d.paiId, nivel: d.paiId ? "supervisao" : "rede",
        nome: d.nome, publico: d.publico, responsavel_id: responsavelId, ...identidade,
      });
  if (error) return { ok: false, erro: "Não deu pra salvar. Tente de novo." };
  refresh();
  return { ok: true };
}
