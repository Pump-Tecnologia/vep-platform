import "server-only";
import { diaDe, diaPorExtenso, horaDe } from "@/lib/datas";
import { supabaseAdmin } from "@/lib/supabase/admin";
import type { Info } from "./informacoes";
import type { ItemProgramacao } from "./programacao";

export async function programacaoDo(eventoId: string): Promise<ItemProgramacao[]> {
  const { data } = await supabaseAdmin().from("evento_programacao").select("id, inicio, fim, titulo, descricao, local, conduz, tipo, so_equipe").eq("evento_id", eventoId).order("inicio");
  return (data ?? []).map(({ inicio, fim, ...i }) => ({ ...i, dia: diaDe(inicio), hora: horaDe(inicio), ate: fim ? horaDe(fim) : null }));
}

export async function informacoesDo(eventoId: string): Promise<Info[]> {
  const { data } = await supabaseAdmin().from("evento_informacoes").select("id, tipo, titulo, texto, telefone, url, so_equipe").eq("evento_id", eventoId).order("ordem");
  return (data ?? []) as Info[];
}

/** Dias do evento, mais algum dia que tenha item fora dele (montagem, por exemplo). */
export function diasDo(evento: { inicio: string | null; fim: string | null }, itens: ItemProgramacao[]) {
  const dias = new Set(itens.map((i) => i.dia));
  if (evento.inicio && evento.fim) {
    const ultimo = diaDe(evento.fim);
    for (let d = diaDe(evento.inicio), n = 0; d <= ultimo && n < 60; n++) {
      dias.add(d);
      d = new Date(Date.parse(`${d}T12:00:00Z`) + 864e5).toISOString().slice(0, 10);
    }
  }
  return [...dias].sort().map((dia) => ({ dia, nome: diaPorExtenso(dia) }));
}
