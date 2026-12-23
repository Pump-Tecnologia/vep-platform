import "server-only";
import type { Usuario } from "@/lib/auth";
import { pode } from "@/lib/permissoes";
import { supabaseAdmin } from "@/lib/supabase/admin";

/** Turmas em que é professor, auxiliar ou coordenador. */
export async function turmasQueEnsino(pessoaId: string): Promise<string[]> {
  const db = supabaseAdmin();
  const [{ data: titular }, { data: auxiliar }] = await Promise.all([
    db.from("escola_turmas").select("id").or(`professor_id.eq.${pessoaId},coordenador_id.eq.${pessoaId}`),
    db.from("escola_turma_professores").select("turma_id").eq("pessoa_id", pessoaId),
  ]);
  return [...new Set([...(titular ?? []).map((t) => t.id), ...(auxiliar ?? []).map((t) => t.turma_id)])];
}

/** Pode fazer chamada, matricular e gerar aulas nesta turma? */
export async function ensinaTurma(u: Usuario, turmaId: string) {
  const { data: t } = await supabaseAdmin().from("escola_turmas").select("igreja_id").eq("id", turmaId).maybeSingle();
  if (!t) return false;
  return pode(u.permissoes, t.igreja_id, "escola.editar") || (await turmasQueEnsino(u.pessoaId)).includes(turmaId);
}
