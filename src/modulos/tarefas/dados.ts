import "server-only";
import { supabaseAdmin } from "@/lib/supabase/admin";
import type { Tarefa } from "./lista";

export async function tarefasDe(coluna: "evento_id" | "ministerio_id", id: string): Promise<Tarefa[]> {
  const { data } = await supabaseAdmin().from("tarefas").select("id, titulo, prazo, feita_em, responsavel:pessoas!tarefas_responsavel_id_fkey(nome)").eq(coluna, id).order("prazo", { nullsFirst: false }).order("created_at");
  return (data ?? []).map((t) => ({ id: t.id, titulo: t.titulo, prazo: t.prazo, feita: !!t.feita_em, responsavel: (t.responsavel as unknown as { nome: string } | null)?.nome ?? null }));
}
