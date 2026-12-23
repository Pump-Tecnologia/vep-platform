"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { usuarioAtual } from "@/lib/auth";
import { pessoaDaBusca } from "@/lib/pessoas";
import { pode } from "@/lib/permissoes";
import { supabaseAdmin } from "@/lib/supabase/admin";

const Turma = z.object({
  nivelId: z.guid(),
  nome: z.string().trim().min(2, "Dê um nome").max(120),
  inicio: z.iso.date("Escolha a data de início"),
  dia: z.coerce.number().int().min(0).max(6),
  horario: z.string().regex(/^\d{2}:\d{2}$/, "Escolha o horário"),
  local: z.string().trim().max(120).transform((v) => v || null),
  professor: z.string().trim().max(120),
});

export async function criarTurma(_: { erro: string } | null, fd: FormData): Promise<{ erro: string }> {
  const u = await usuarioAtual();
  if (!u) return { erro: "Faça login de novo." };
  const r = Turma.safeParse({
    nivelId: fd.get("nivel"), nome: fd.get("nome"), inicio: fd.get("inicio"), dia: fd.get("dia"),
    horario: fd.get("horario"), local: fd.get("local") ?? "", professor: fd.get("professor") ?? "",
  });
  if (!r.success) return { erro: r.error.issues[0]?.message ?? "Confira os campos." };
  const db = supabaseAdmin();
  const { data: nivel } = await db.from("escola_niveis").select("igreja_id").eq("id", r.data.nivelId).eq("ativo", true).maybeSingle();
  if (!nivel || !pode(u.permissoes, nivel.igreja_id, "escola.editar")) return { erro: "Sem permissão pra criar turma nesta igreja." };
  let professorId: string | null = null;
  if (r.data.professor) {
    const p = await pessoaDaBusca(r.data.professor, [nivel.igreja_id]);
    if ("erro" in p) return p;
    professorId = p.id;
  }
  const { data: t, error } = await db
    .from("escola_turmas")
    .insert({
      nivel_id: r.data.nivelId, igreja_id: nivel.igreja_id, nome: r.data.nome, professor_id: professorId,
      inicio: r.data.inicio, dia_semana: r.data.dia, horario: r.data.horario, local: r.data.local,
    })
    .select("id")
    .single();
  if (error) return { erro: "Não deu pra criar a turma. Tente de novo." };
  redirect(`/painel/escola/turma/${t.id}`);
}
