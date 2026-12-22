"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { pessoaAtualId } from "@/lib/celulas/sessao";
import { celulasVisiveis, pessoaPorTelefone } from "@/lib/celulas/acesso";

export type Resultado = { ok: boolean; erro?: string } | null;

const telefone = z
  .string()
  .transform((t) => t.replace(/\D/g, ""))
  .refine((t) => /^\d{10,11}$/.test(t), "WhatsApp com DDD");

async function exigirLogin() {
  const id = await pessoaAtualId();
  if (!id) throw new Error("Faça login de novo.");
  return id;
}

/** Discipulado que pertence ao usuário (como discipulador). */
async function meuDiscipulado(pessoaId: string, discipuladoId: string) {
  const { data } = await supabaseAdmin()
    .from("discipulados")
    .select("id, discipulo_id, etapa_atual_id")
    .eq("id", discipuladoId)
    .eq("discipulador_id", pessoaId)
    .is("ate", null)
    .maybeSingle();
  if (!data) throw new Error("Discipulado não encontrado.");
  return data;
}

// ---------------------------------------------------------------- discipulado
export async function novoDiscipulo(_: Resultado, fd: FormData): Promise<Resultado> {
  const eu = await exigirLogin();
  const r = z
    .object({ nome: z.string().trim().min(2).max(120), telefone })
    .safeParse({ nome: fd.get("nome"), telefone: fd.get("telefone") ?? "" });
  if (!r.success) return { ok: false, erro: r.error.issues[0]?.message };
  const db = supabaseAdmin();
  const discipulo = await pessoaPorTelefone(r.data.nome, r.data.telefone);
  if (discipulo === eu) return { ok: false, erro: "Você não pode se discipular." };
  const { data: cel } = await db
    .from("celula_participantes")
    .select("celulas(igreja_id)")
    .eq("pessoa_id", eu)
    .is("ate", null)
    .maybeSingle();
  const igreja = (cel?.celulas as unknown as { igreja_id: string } | null)?.igreja_id;
  if (!igreja) return { ok: false, erro: "Você precisa estar numa célula." };
  const { data: primeiro } = await db
    .from("trilha_etapas")
    .select("id")
    .eq("igreja_id", igreja)
    .eq("codigo", "gui-1")
    .maybeSingle();
  const { error } = await db
    .from("discipulados")
    .insert({ igreja_id: igreja, discipulador_id: eu, discipulo_id: discipulo, etapa_atual_id: primeiro?.id ?? null });
  if (error?.code === "23505") return { ok: false, erro: "Essa pessoa já tem discipulador." };
  if (error) return { ok: false, erro: error.message };
  refresh();
  return { ok: true };
}

export async function registrarDiscipulado(fd: FormData) {
  const eu = await exigirLogin();
  const id = z.guid().parse(fd.get("discipuladoId"));
  const d = await meuDiscipulado(eu, id);
  const quando = String(fd.get("quando") ?? "");
  const agendar = fd.get("agora") !== "1" && quando !== "";
  if (fd.get("agora") !== "1" && !agendar) throw new Error("Escolha a data do encontro");
  const inicio = agendar ? new Date(`${quando}:00-03:00`) : new Date();
  if (Number.isNaN(inicio.getTime())) throw new Error("Data inválida");
  await supabaseAdmin()
    .from("discipulado_encontros")
    .insert({
      discipulado_id: d.id,
      inicio: inicio.toISOString(),
      realizado: !agendar,
      etapa_id: d.etapa_atual_id,
      notas: String(fd.get("notas") ?? "").slice(0, 2000) || null,
    });
  refresh();
}

export async function concluirModulo(fd: FormData) {
  const eu = await exigirLogin();
  const d = await meuDiscipulado(eu, z.guid().parse(fd.get("discipuladoId")));
  if (!d.etapa_atual_id) throw new Error("Sem módulo atual");
  const { error } = await supabaseAdmin().rpc("concluir_modulo", { p_discipulado: d.id, p_etapa: d.etapa_atual_id });
  if (error) throw new Error(error.message);
  refresh();
}

// ---------------------------------------------------------------- saúde
/** Supervisor (ou acima) dá notas manuais para o líder em treinamento. */
export async function avaliarSaude(_: Resultado, fd: FormData): Promise<Resultado> {
  const eu = await exigirLogin();
  const pessoa = z.guid().parse(fd.get("pessoaId"));
  if (pessoa === eu) return { ok: false, erro: "Você não pode se avaliar." };
  const db = supabaseAdmin();
  const { data: cp } = await db.from("celula_participantes").select("celula_id").eq("pessoa_id", pessoa).is("ate", null).maybeSingle();
  if (!cp || (await celulasVisiveis(eu)).get(cp.celula_id) !== "supervisor") return { ok: false, erro: "Só a supervisão avalia." };
  const notas = [...fd.entries()]
    .filter(([k, v]) => k.startsWith("nota:") && String(v) !== "")
    .map(([k, v]) => ({ criterio_id: k.slice(5), nota: Number(v) }));
  if (notas.some((n) => !(n.nota >= 0 && n.nota <= 10) || !/^[0-9a-f-]{36}$/.test(n.criterio_id)))
    return { ok: false, erro: "Notas de 0 a 10." };
  if (!notas.length) return { ok: false, erro: "Preencha ao menos uma nota." };
  const obs = String(fd.get("observacao") ?? "").slice(0, 1000) || null;
  const { error } = await db
    .from("saude_avaliacoes")
    .insert(notas.map((n) => ({ ...n, pessoa_id: pessoa, avaliado_por: eu, observacao: obs })));
  if (error) return { ok: false, erro: error.message };
  refresh();
  return { ok: true };
}

// ---------------------------------------------------------------- escola
async function turmaQueEnsino(eu: string, turmaId: string) {
  const db = supabaseAdmin();
  const [{ data: t }, { data: aux }, { data: pap }] = await Promise.all([
    db.from("escola_turmas").select("id, igreja_id, professor_id, coordenador_id").eq("id", turmaId).maybeSingle(),
    db.from("escola_turma_professores").select("pessoa_id").eq("turma_id", turmaId).eq("pessoa_id", eu),
    db.from("papeis").select("igreja_id").eq("pessoa_id", eu).in("papel", ["admin", "secretaria"]),
  ]);
  if (!t) throw new Error("Turma não encontrada");
  const ok =
    t.professor_id === eu || t.coordenador_id === eu || (aux ?? []).length > 0 || (pap ?? []).some((p) => p.igreja_id === t.igreja_id);
  if (!ok) throw new Error("Sem permissão nesta turma");
  return t;
}

export async function salvarChamada(fd: FormData) {
  const eu = await exigirLogin();
  const aulaId = z.guid().parse(fd.get("aulaId"));
  const db = supabaseAdmin();
  const { data: aula } = await db.from("escola_aulas").select("turma_id").eq("id", aulaId).single();
  await turmaQueEnsino(eu, aula!.turma_id);
  const presentes = new Set(fd.getAll("presente").map(String));
  const { data: mats } = await db.from("escola_matriculas").select("id").eq("turma_id", aula!.turma_id).eq("status", "ativa");
  await db.from("escola_presencas").upsert(
    (mats ?? []).map((m) => ({ aula_id: aulaId, matricula_id: m.id, presente: presentes.has(m.id) })),
    { onConflict: "aula_id,matricula_id" },
  );
  refresh();
}

export async function matricular(_: Resultado, fd: FormData): Promise<Resultado> {
  const eu = await exigirLogin();
  const turmaId = z.guid().parse(fd.get("turmaId"));
  await turmaQueEnsino(eu, turmaId);
  const r = z
    .object({ nome: z.string().trim().min(2).max(120), telefone })
    .safeParse({ nome: fd.get("nome"), telefone: fd.get("telefone") ?? "" });
  if (!r.success) return { ok: false, erro: r.error.issues[0]?.message };
  const pessoa = await pessoaPorTelefone(r.data.nome, r.data.telefone);
  const { error } = await supabaseAdmin().from("escola_matriculas").insert({ turma_id: turmaId, pessoa_id: pessoa });
  if (error?.code === "23505") return { ok: false, erro: "Já matriculado." };
  if (error) return { ok: false, erro: error.message };
  refresh();
  return { ok: true };
}

export async function gerarAulas(fd: FormData) {
  const eu = await exigirLogin();
  const turmaId = z.guid().parse(fd.get("turmaId"));
  await turmaQueEnsino(eu, turmaId);
  const { error } = await supabaseAdmin().rpc("gerar_aulas", { p_turma: turmaId });
  if (error) throw new Error(error.message);
  refresh();
}
