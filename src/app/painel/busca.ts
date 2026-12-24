"use server";

import type { EspacoId } from "@/components/ui";
import { usuarioAtual } from "@/lib/auth";
import { filtroCelulas } from "@/lib/celulas/acesso";
import { dataBR } from "@/lib/format";
import { ministeriosDoPainel } from "@/lib/ministerios/acesso";
import { acessoPainel, igrejasFiltradas } from "@/lib/painel";
import { termoSeguro } from "@/lib/pessoas";
import { supabaseAdmin } from "@/lib/supabase/admin";

export type Achado = { espaco: EspacoId | "evento"; nome: string; detalhe?: string; href: string; cor?: string | null; icone?: string | null };

const POR_FRENTE = 5;

/** Procura em todas as frentes que a pessoa alcança, com o mesmo filtro de cada lista. */
export async function buscarTudo(q: string): Promise<Achado[]> {
  const u = await usuarioAtual();
  const termo = termoSeguro(String(q).slice(0, 80));
  if (!u || termo.length < 2) return [];
  const { areas } = await acessoPainel(u);
  const db = supabaseAdmin();
  const como = `%${termo}%`;
  const digitos = termo.replace(/\D/g, "");
  const nada = Promise.resolve([] as Achado[]);

  const listas = await Promise.all([
    areas.has("eventos") ? (async () => {
      const { data } = await db.from("eventos").select("id, nome, inicio, cor, icone").in("igreja_id", await igrejasFiltradas(u, ["eventos.ver", "eventos.editar", "eventos.vender", "eventos.checkin"])).ilike("nome", como).order("inicio", { ascending: false }).limit(POR_FRENTE);
      return (data ?? []).map((e): Achado => ({ espaco: "evento", nome: e.nome, detalhe: e.inicio ? dataBR(e.inicio) : "data a definir", cor: e.cor, icone: e.icone, href: `/painel/eventos/${e.id}` }));
    })() : nada,
    areas.has("pessoas") ? (async () => {
      const filtros = [`nome.ilike.*${termo}*`, digitos.length >= 4 && `telefone.like.*${digitos}*`].filter(Boolean).join(",");
      const { data } = await db.from("pessoas").select("id, nome, telefone, vinculos!inner(igreja_id)").in("vinculos.igreja_id", await igrejasFiltradas(u, ["pessoas.ver", "pessoas.editar"])).or(filtros).order("nome").limit(POR_FRENTE + 3);
      return (data ?? []).map((p): Achado => ({ espaco: "pessoas", nome: p.nome, detalhe: p.telefone ?? undefined, href: `/painel/pessoas/${p.id}` }));
    })() : nada,
    areas.has("celulas") ? (async () => {
      const filtro = await filtroCelulas(u, await igrejasFiltradas(u, ["celulas.ver", "celulas.editar"]));
      if (!filtro) return [];
      const { data } = await db.from("celulas").select("id, nome, bairro").or(filtro).neq("status", "encerrada").ilike("nome", como).order("nome").limit(POR_FRENTE);
      return (data ?? []).map((c): Achado => ({ espaco: "celulas", nome: c.nome, detalhe: c.bairro ?? undefined, href: `/painel/celulas/${c.id}` }));
    })() : nada,
    areas.has("ministerios") ? (async () => {
      const semAcento = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
      const meus = await ministeriosDoPainel(u, await igrejasFiltradas(u, ["ministerios.ver", "ministerios.editar"]));
      return meus.filter((m) => semAcento(m.nome).includes(semAcento(termo))).slice(0, POR_FRENTE).map((m): Achado => ({ espaco: "ministerios", nome: m.nome, detalhe: m.igreja, href: `/painel/ministerios/${m.id}` }));
    })() : nada,
    areas.has("escola") ? (async () => {
      const { data } = await db.from("escola_turmas").select("id, nome").in("igreja_id", await igrejasFiltradas(u, ["escola.ver", "escola.editar"])).ilike("nome", como).order("nome").limit(POR_FRENTE);
      return (data ?? []).map((t): Achado => ({ espaco: "escola", nome: t.nome, href: `/painel/escola/turma/${t.id}` }));
    })() : nada,
  ]);
  return listas.flat();
}
