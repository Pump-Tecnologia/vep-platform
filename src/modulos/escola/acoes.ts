"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { usuarioAtual, type Usuario } from "@/lib/auth";
import { supervisionaCelula } from "@/lib/celulas/acesso";
import { ensinaTurma } from "@/lib/escola/acesso";
import { pode } from "@/lib/permissoes";
import { supabaseAdmin } from "@/lib/supabase/admin";

/*
 * Escolas. Conteúdo do módulo: quem tem escola.editar. Turma: o professor dela também.
 * Tudo devolve Resultado pra tela mostrar o erro no lugar.
 */
export type Resultado = { ok: boolean; erro?: string } | null;

const SEM_LOGIN = { ok: false, erro: "Faça login de novo." };
const SEM = { ok: false, erro: "Sem permissão." };
const FALHOU = { ok: false, erro: "Não deu pra salvar. Tente de novo." };
const campos = (fd: FormData) => Object.fromEntries(fd);
const invalido = (e: z.ZodError) => ({ ok: false, erro: e.issues[0]?.message ?? "Confira os campos." });

const vazio = (v: unknown) => (v === "" || v === undefined ? null : v);
const opcional = (max: number) => z.string().trim().max(max).default("").transform((t) => t || null);
const idOpcional = z.preprocess(vazio, z.guid().nullable());
const inteiro = (min: number, max: number) => z.preprocess(vazio, z.coerce.number().int().min(min).max(max).nullable());
const nota = z.preprocess((v) => vazio(typeof v === "string" ? v.replace(",", ".") : v), z.coerce.number().min(0, "A nota vai de 0 a 10.").max(10, "A nota vai de 0 a 10.").nullable());
const marcado = z.enum(["1", "0"]).default("0").transform((v) => v === "1");
const https = z.url({ protocol: /^https$/, error: "O link precisa começar com https://" }).max(500);
const nome = z.string().trim().min(2, "Dê um nome.").max(120);
const quandoLocal = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "Escolha a data e a hora.").transform((v) => new Date(`${v}:00-03:00`).toISOString());

/** As regras do banco falam português: "ESCOLA: a turma está lotada". O resto vira erro genérico. */
function pronto(error: { message: string; code?: string } | null): Resultado {
  if (error) {
    const regra = error.message.match(/^ESCOLA: ([\s\S]+)$/)?.[1];
    if (regra) return { ok: false, erro: regra[0].toUpperCase() + regra.slice(1) };
    if (error.code === "23505") return { ok: false, erro: "Já existe um com esse nome ou número." };
    return FALHOU;
  }
  refresh();
  return { ok: true };
}

async function gestao(igrejaId: string | undefined) {
  const u = await usuarioAtual();
  if (!u) return { erro: SEM_LOGIN } as const;
  return igrejaId && pode(u.permissoes, igrejaId, "escola.editar") ? ({ u } as const) : ({ erro: SEM } as const);
}
/** Módulo que a pessoa pode editar. */
async function modulo(nivelId: string) {
  const { data } = await supabaseAdmin().from("escola_niveis").select("igreja_id").eq("id", nivelId).maybeSingle();
  const g = await gestao(data?.igreja_id);
  if ("erro" in g) return { erro: g.erro! } as const;
  return { u: g.u, igrejaId: data!.igreja_id as string } as const;
}
async function atividadeEditavel(atividadeId: string) {
  const { data } = await supabaseAdmin().from("escola_atividades").select("nivel_id").eq("id", atividadeId).maybeSingle();
  return data ? modulo(data.nivel_id) : ({ erro: SEM } as const);
}
/** Turma que a pessoa ensina ou administra. */
async function turma(turmaId: string | undefined) {
  const u = await usuarioAtual();
  if (!u) return { erro: SEM_LOGIN } as const;
  return turmaId && (await ensinaTurma(u, turmaId)) ? ({ u } as const) : ({ erro: SEM } as const);
}
async function turmaDe(tabela: "escola_aulas" | "escola_matriculas" | "escola_entregas", id: string) {
  const { data } = await supabaseAdmin().from(tabela).select("turma_id").eq("id", id).maybeSingle();
  return turma(data?.turma_id);
}

// ------------------------------------------------------------- catálogo
export async function salvarEscola(_: Resultado, fd: FormData): Promise<Resultado> {
  const r = z
    .object({ id: idOpcional, igrejaId: z.guid(), nome, descricao: opcional(1000), ordem: z.coerce.number().int().min(1).max(99).default(1), formaLider: marcado, ativa: marcado })
    .safeParse(campos(fd));
  if (!r.success) return invalido(r.error);
  const g = await gestao(r.data.igrejaId);
  if ("erro" in g) return g.erro!;
  const linha = { nome: r.data.nome, descricao: r.data.descricao, ordem: r.data.ordem, forma_lider: r.data.formaLider, ativa: r.data.ativa };
  const db = supabaseAdmin().from("escolas");
  // a igreja vem do formulário: só muda escola que já é dela
  const { error } = r.data.id ? await db.update(linha).eq("id", r.data.id).eq("igreja_id", r.data.igrejaId) : await db.insert({ ...linha, igreja_id: r.data.igrejaId });
  return pronto(error);
}

export async function salvarModulo(_: Resultado, fd: FormData): Promise<Resultado> {
  const r = z
    .object({
      id: idOpcional, escolaId: z.guid(), nome, descricao: opcional(1000), ordem: z.coerce.number().int().min(1).max(99), totalAulas: inteiro(1, 200),
      frequenciaMin: z.coerce.number().int().min(0).max(100).default(75), notaMin: nota, aprovacao: z.enum(["automatica", "manual"]).default("automatica"),
      preRequisitoId: idOpcional, etapaId: idOpcional, livro: opcional(120), ativo: marcado,
    })
    .safeParse(campos(fd));
  if (!r.success) return invalido(r.error);
  const d = r.data;
  const db = supabaseAdmin();
  const { data: escola } = await db.from("escolas").select("igreja_id").eq("id", d.escolaId).maybeSingle();
  const g = await gestao(escola?.igreja_id);
  if ("erro" in g) return g.erro!;
  if (d.ativo && !d.totalAulas) return { ok: false, erro: "Diga quantas aulas o módulo tem antes de abrir." };
  if (d.preRequisitoId && d.preRequisitoId === d.id) return { ok: false, erro: "O módulo não pode depender dele mesmo." };
  for (const [tabela, id] of [["escola_niveis", d.preRequisitoId], ["trilha_etapas", d.etapaId]] as const) {
    if (id && !(await db.from(tabela).select("id").eq("id", id).eq("igreja_id", escola!.igreja_id).maybeSingle()).data) return SEM;
  }
  const linha = {
    nome: d.nome, descricao: d.descricao, ordem: d.ordem, total_aulas: d.totalAulas, frequencia_min: d.frequenciaMin, nota_min: d.notaMin,
    aprovacao: d.aprovacao, pre_requisito_id: d.preRequisitoId, trilha_etapa_id: d.etapaId, livro: d.livro, ativo: d.ativo,
  };
  const { error } = d.id
    ? await db.from("escola_niveis").update(linha).eq("id", d.id).eq("escola_id", d.escolaId)
    : await db.from("escola_niveis").insert({ ...linha, escola_id: d.escolaId, igreja_id: escola!.igreja_id });
  return pronto(error);
}

// ------------------------------------------------------------- conteúdo do módulo
/** Título e resumo da aula N, iguais pra toda turma. */
export async function salvarConteudo(_: Resultado, fd: FormData): Promise<Resultado> {
  const r = z.object({ nivelId: z.guid(), numero: z.coerce.number().int().min(1).max(200), titulo: nome, resumo: opcional(3000) }).safeParse(campos(fd));
  if (!r.success) return invalido(r.error);
  const m = await modulo(r.data.nivelId);
  if ("erro" in m) return m.erro!;
  const { error } = await supabaseAdmin()
    .from("escola_conteudos")
    .upsert({ nivel_id: r.data.nivelId, numero: r.data.numero, titulo: r.data.titulo, resumo: r.data.resumo }, { onConflict: "nivel_id,numero" });
  return pronto(error);
}

/** Com turmaId é um extra só daquela turma, e o professor pode pôr. */
export async function salvarMaterial(_: Resultado, fd: FormData): Promise<Resultado> {
  const r = z
    .object({ nivelId: z.guid(), turmaId: idOpcional, aulaNumero: inteiro(1, 200), tipo: z.enum(["link", "pdf", "video"]), titulo: nome, url: https })
    .safeParse(campos(fd));
  if (!r.success) return invalido(r.error);
  const d = r.data;
  const db = supabaseAdmin();
  const a = d.turmaId ? await turma(d.turmaId) : await modulo(d.nivelId);
  if ("erro" in a) return a.erro!;
  if (d.turmaId && !(await db.from("escola_turmas").select("id").eq("id", d.turmaId).eq("nivel_id", d.nivelId).maybeSingle()).data) return SEM;
  const { error } = await db.from("escola_materiais").insert({ nivel_id: d.nivelId, turma_id: d.turmaId, aula_numero: d.aulaNumero, tipo: d.tipo, titulo: d.titulo, url: d.url });
  return pronto(error);
}

export async function removerMaterial(id: string): Promise<Resultado> {
  if (!z.guid().safeParse(id).success) return SEM;
  const db = supabaseAdmin();
  const { data: m } = await db.from("escola_materiais").select("nivel_id, turma_id").eq("id", id).maybeSingle();
  if (!m) return SEM;
  const a = m.turma_id ? await turma(m.turma_id) : await modulo(m.nivel_id);
  if ("erro" in a) return a.erro!;
  return pronto((await db.from("escola_materiais").delete().eq("id", id)).error);
}

/** Trabalho ou prova. A nota de corte fica vazia até a igreja definir. */
export async function salvarAtividade(_: Resultado, fd: FormData): Promise<Resultado> {
  const r = z
    .object({
      id: idOpcional, nivelId: z.guid(), tipo: z.enum(["trabalho", "prova"]), titulo: nome, instrucoes: opcional(5000),
      peso: z.coerce.number().min(0).max(100).default(1), notaCorte: nota, obrigatoria: marcado, aceitaAtraso: marcado,
      aulaNumero: inteiro(1, 200), prazoDias: inteiro(0, 365),
    })
    .safeParse(campos(fd));
  if (!r.success) return invalido(r.error);
  const d = r.data;
  const m = await modulo(d.nivelId);
  if ("erro" in m) return m.erro!;
  const linha = {
    titulo: d.titulo, instrucoes: d.instrucoes, peso: d.peso, nota_corte: d.notaCorte, obrigatoria: d.obrigatoria, aceita_atraso: d.aceitaAtraso,
    aula_numero: d.aulaNumero, prazo_dias: d.prazoDias,
  };
  const db = supabaseAdmin().from("escola_atividades");
  const { error } = d.id ? await db.update(linha).eq("id", d.id).eq("nivel_id", d.nivelId) : await db.insert({ ...linha, nivel_id: d.nivelId, tipo: d.tipo });
  return pronto(error);
}

/** Tira de uso nas próximas turmas. Quem já está fazendo continua. */
export async function arquivarAtividade(atividadeId: string): Promise<Resultado> {
  if (!z.guid().safeParse(atividadeId).success) return SEM;
  const m = await atividadeEditavel(atividadeId);
  if ("erro" in m) return m.erro!;
  return pronto((await supabaseAdmin().from("escola_atividades").update({ ativa: false }).eq("id", atividadeId)).error);
}

/** Prova já respondida não muda: isto abre uma cópia editável pras próximas turmas. */
export async function novaVersaoDaProva(atividadeId: string): Promise<Resultado> {
  if (!z.guid().safeParse(atividadeId).success) return SEM;
  const m = await atividadeEditavel(atividadeId);
  if ("erro" in m) return m.erro!;
  return pronto((await supabaseAdmin().rpc("nova_versao_atividade", { p_atividade: atividadeId })).error);
}

const Questao = z
  .object({
    id: z.guid().nullable().default(null),
    atividadeId: z.guid(),
    ordem: z.number().int().min(0).max(500),
    tipo: z.enum(["multipla", "dissertativa", "arquivo"]),
    enunciado: z.string().trim().min(3, "Escreva a pergunta.").max(3000),
    opcoes: z.array(z.string().trim().min(1, "Tem opção em branco.").max(500)).max(8).default([]),
    /** Posição da certa, a partir de 1. */
    correta: z.number().int().min(1).nullable().default(null),
    valor: z.number().positive("A questão precisa valer alguma coisa.").max(100),
  })
  .refine((q) => q.tipo !== "multipla" || (q.opcoes.length >= 2 && q.correta !== null && q.correta <= q.opcoes.length), "Coloque pelo menos 2 opções e marque a certa.");

export async function salvarQuestao(dados: z.input<typeof Questao>): Promise<Resultado> {
  const r = Questao.safeParse(dados);
  if (!r.success) return invalido(r.error);
  const q = r.data;
  const m = await atividadeEditavel(q.atividadeId);
  if ("erro" in m) return m.erro!;
  const multipla = q.tipo === "multipla";
  const linha = { ordem: q.ordem, tipo: q.tipo, enunciado: q.enunciado, opcoes: multipla ? q.opcoes : [], correta: multipla ? q.correta : null, valor: q.valor };
  const db = supabaseAdmin();
  const { data: prova } = await db.from("escola_atividades").select("tipo").eq("id", q.atividadeId).single();
  if (prova?.tipo !== "prova") return { ok: false, erro: "Só prova tem questões." };
  const { error } = q.id
    ? await db.from("escola_questoes").update(linha).eq("id", q.id).eq("atividade_id", q.atividadeId)
    : await db.from("escola_questoes").insert({ ...linha, atividade_id: q.atividadeId });
  return pronto(error);
}

export async function removerQuestao(questaoId: string): Promise<Resultado> {
  if (!z.guid().safeParse(questaoId).success) return SEM;
  const db = supabaseAdmin();
  const { data: q } = await db.from("escola_questoes").select("atividade_id").eq("id", questaoId).maybeSingle();
  const m = q ? await atividadeEditavel(q.atividade_id) : ({ erro: SEM } as const);
  if ("erro" in m) return m.erro!;
  return pronto((await db.from("escola_questoes").delete().eq("id", questaoId)).error);
}

/** Liga ou desliga um produto da Loja ao módulo. Preço e estoque continuam só na Loja. */
export async function vincularProduto(_: Resultado, fd: FormData): Promise<Resultado> {
  const r = z.object({ nivelId: z.guid(), produtoId: z.guid(), obrigatorio: marcado, vincular: marcado }).safeParse(campos(fd));
  if (!r.success) return invalido(r.error);
  const m = await modulo(r.data.nivelId);
  if ("erro" in m) return m.erro!;
  const db = supabaseAdmin();
  if (!r.data.vincular) return pronto((await db.from("escola_nivel_produtos").delete().eq("nivel_id", r.data.nivelId).eq("produto_id", r.data.produtoId)).error);
  const { data: p } = await db.from("produtos").select("id").eq("id", r.data.produtoId).eq("igreja_id", m.igrejaId).maybeSingle();
  if (!p) return { ok: false, erro: "Esse produto não é da loja desta igreja." };
  return pronto((await db.from("escola_nivel_produtos").upsert({ nivel_id: r.data.nivelId, produto_id: p.id, obrigatorio: r.data.obrigatorio })).error);
}

// ------------------------------------------------------------- turma
/** Cria a turma já com o calendário de aulas e as atividades do módulo marcadas. */
export async function abrirTurma(_: Resultado, fd: FormData): Promise<Resultado> {
  const r = z
    .object({
      nivelId: z.guid(), nome, inicio: z.iso.date("Escolha a data de início."), dia: z.coerce.number().int().min(0).max(6),
      horario: z.string().regex(/^\d{2}:\d{2}$/, "Escolha o horário."), local: opcional(120), online: marcado, vagas: inteiro(1, 5000),
      professorId: idOpcional, coordenadorId: idOpcional,
    })
    .safeParse(campos(fd));
  if (!r.success) return invalido(r.error);
  const d = r.data;
  const m = await modulo(d.nivelId);
  if ("erro" in m) return m.erro!;
  const { error } = await supabaseAdmin().rpc("abrir_turma", {
    p_nivel: d.nivelId, p_nome: d.nome, p_inicio: d.inicio, p_dia: d.dia, p_horario: d.horario, p_local: d.local, p_online: d.online, p_vagas: d.vagas,
    p_professor: d.professorId, p_coordenador: d.coordenadorId,
  });
  return pronto(error);
}

/** Data de liberação e prazo de um trabalho ou prova nesta turma. */
export async function marcarAtividade(_: Resultado, fd: FormData): Promise<Resultado> {
  const r = z.object({ turmaId: z.guid(), atividadeId: z.guid(), libera: quandoLocal, prazo: z.preprocess(vazio, quandoLocal.nullable()) }).safeParse(campos(fd));
  if (!r.success) return invalido(r.error);
  const t = await turma(r.data.turmaId);
  if ("erro" in t) return t.erro!;
  const { error } = await supabaseAdmin().rpc("marcar_atividade", { p_turma: r.data.turmaId, p_atividade: r.data.atividadeId, p_libera: r.data.libera, p_prazo: r.data.prazo });
  return pronto(error);
}

/** Remarca a aula e avisa a turma. Com `seguintes`, empurra o resto do calendário junto. */
export async function remarcarAula(_: Resultado, fd: FormData): Promise<Resultado> {
  const r = z.object({ aulaId: z.guid(), inicio: quandoLocal, seguintes: marcado }).safeParse(campos(fd));
  if (!r.success) return invalido(r.error);
  const t = await turmaDe("escola_aulas", r.data.aulaId);
  if ("erro" in t) return t.erro!;
  const { error } = await supabaseAdmin().rpc("remarcar_aula", { p_aula: r.data.aulaId, p_inicio: r.data.inicio, p_seguintes: r.data.seguintes });
  return pronto(error);
}

/** `forcar` aceita sem o módulo anterior: só a gestão da escola. */
export async function matricularAluno(_: Resultado, fd: FormData): Promise<Resultado> {
  const r = z.object({ turmaId: z.guid(), pessoaId: z.guid(), forcar: marcado }).safeParse(campos(fd));
  if (!r.success) return invalido(r.error);
  const t = await turma(r.data.turmaId);
  if ("erro" in t) return t.erro!;
  if (r.data.forcar) {
    const { data } = await supabaseAdmin().from("escola_turmas").select("igreja_id").eq("id", r.data.turmaId).single();
    if (!data || !pode(t.u!.permissoes, data.igreja_id, "escola.editar")) return SEM;
  }
  const { error } = await supabaseAdmin().rpc("matricular_aluno", { p_turma: r.data.turmaId, p_pessoa: r.data.pessoaId, p_forcar: r.data.forcar });
  return pronto(error);
}

/** Código que o professor mostra na sala. Vale 30 minutos. */
export async function abrirCheckin(aulaId: string): Promise<{ ok: true; codigo: string } | { ok: false; erro: string }> {
  if (!z.guid().safeParse(aulaId).success) return SEM as { ok: false; erro: string };
  const t = await turmaDe("escola_aulas", aulaId);
  if ("erro" in t) return t.erro as { ok: false; erro: string };
  const { data, error } = await supabaseAdmin().rpc("abrir_checkin", { p_aula: aulaId, p_autor: t.u.pessoaId });
  const r = pronto(error);
  return r?.ok ? { ok: true, codigo: data as string } : { ok: false, erro: r?.erro ?? FALHOU.erro };
}

/** Só quem o professor mexeu ou confirmou. Check-in feito depois de abrir a tela não vira falta. */
export async function salvarPresencas(dados: { aulaId: string; presentes: string[]; ausentes: string[] }): Promise<Resultado> {
  const r = z.object({ aulaId: z.guid(), presentes: z.array(z.guid()).max(1000), ausentes: z.array(z.guid()).max(1000) }).safeParse(dados);
  if (!r.success) return invalido(r.error);
  const t = await turmaDe("escola_aulas", r.data.aulaId);
  if ("erro" in t) return t.erro!;
  const { error } = await supabaseAdmin().rpc("salvar_chamada", { p_aula: r.data.aulaId, p_presentes: r.data.presentes, p_ausentes: r.data.ausentes });
  return pronto(error);
}

const Correcao = z
  .object({
    entregaId: z.guid(),
    /** Trabalho. */
    nota: z.number().min(0).max(10).nullable().default(null),
    /** Prova: pontos por questão. A nota sai da soma. */
    pontos: z.record(z.guid(), z.number().min(0)).default({}),
    comentario: z.string().trim().max(3000).default(""),
    devolver: z.boolean().default(false),
  })
  .refine((c) => !c.devolver || c.comentario, "Diga pro aluno o que ajustar.");

export async function corrigirEntrega(dados: z.input<typeof Correcao>): Promise<Resultado> {
  const r = Correcao.safeParse(dados);
  if (!r.success) return invalido(r.error);
  const t = await turmaDe("escola_entregas", r.data.entregaId);
  if ("erro" in t) return t.erro!;
  const { error } = await supabaseAdmin().rpc("corrigir_entrega", {
    p_entrega: r.data.entregaId, p_autor: t.u.pessoaId, p_nota: r.data.nota, p_comentario: r.data.comentario || null, p_pontos: r.data.pontos, p_devolver: r.data.devolver,
  });
  return pronto(error);
}

/** Aprovação manual, desistência ou volta atrás. Decidir contra o cálculo pede motivo. */
export async function decidirMatricula(_: Resultado, fd: FormData): Promise<Resultado> {
  const r = z.object({ matriculaId: z.guid(), status: z.enum(["aprovada", "reprovada", "desistente", "ativa"]), motivo: opcional(500) }).safeParse(campos(fd));
  if (!r.success) return invalido(r.error);
  const t = await turmaDe("escola_matriculas", r.data.matriculaId);
  if ("erro" in t) return t.erro!;
  const db = supabaseAdmin();
  const { data: d, error: falhou } = await db.from("escola_diario").select("status, encerrada, falta").eq("matricula_id", r.data.matriculaId).single();
  if (falhou) return FALHOU;
  const contra = (r.data.status === "aprovada" && d.falta.length > 0) || (r.data.status === "reprovada" && !d.falta.length) || ["aprovada", "reprovada"].includes(d.status);
  if (contra && !r.data.motivo) return { ok: false, erro: "Escreva o motivo dessa decisão." };
  const { error } = await db.rpc("decidir_matricula", { p_matricula: r.data.matriculaId, p_status: r.data.status, p_autor: t.u.pessoaId, p_motivo: r.data.motivo });
  return pronto(error);
}

export async function encerrarTurma(turmaId: string): Promise<Resultado> {
  if (!z.guid().safeParse(turmaId).success) return SEM;
  const t = await turma(turmaId);
  if ("erro" in t) return t.erro!;
  return pronto((await supabaseAdmin().rpc("encerrar_turma", { p_turma: turmaId, p_autor: t.u.pessoaId })).error);
}

// ------------------------------------------------------------- pronto pra liderar
async function confirmaLider(u: Usuario, pessoaId: string, igrejaId: string) {
  if (pode(u.permissoes, igrejaId, "celulas.editar")) return true;
  const { data } = await supabaseAdmin().from("celula_participantes").select("celula_id").eq("pessoa_id", pessoaId).is("ate", null).maybeSingle();
  return !!data && supervisionaCelula(u, data.celula_id);
}

/** Supervisor ou pastor confirma quem concluiu a escola. Não muda a função na célula. */
export async function confirmarPronto(_: Resultado, fd: FormData): Promise<Resultado> {
  const r = z.object({ escolaId: z.guid(), pessoaId: z.guid(), situacao: z.enum(["confirmado", "ainda_nao"]), observacao: opcional(500) }).safeParse(campos(fd));
  if (!r.success) return invalido(r.error);
  const u = await usuarioAtual();
  if (!u) return SEM_LOGIN;
  const db = supabaseAdmin();
  const { data: e } = await db.from("escolas").select("igreja_id").eq("id", r.data.escolaId).maybeSingle();
  if (!e || r.data.pessoaId === u.pessoaId || !(await confirmaLider(u, r.data.pessoaId, e.igreja_id))) return SEM;
  const { error } = await db
    .from("escola_formados")
    .update({ situacao: r.data.situacao, observacao: r.data.observacao, confirmado_por: u.pessoaId, confirmado_em: new Date().toISOString() })
    .eq("escola_id", r.data.escolaId)
    .eq("pessoa_id", r.data.pessoaId);
  return pronto(error);
}

// ------------------------------------------------------------- aluno
export async function fazerCheckin(_: Resultado, fd: FormData): Promise<Resultado> {
  const r = z.object({ aulaId: z.guid(), codigo: z.string().trim().min(1, "Digite o código da aula.").max(10) }).safeParse(campos(fd));
  if (!r.success) return invalido(r.error);
  const u = await usuarioAtual();
  if (!u) return SEM_LOGIN;
  const { error } = await supabaseAdmin().rpc("fazer_checkin", { p_aula: r.data.aulaId, p_pessoa: u.pessoaId, p_codigo: r.data.codigo });
  return pronto(error);
}

const linkOpcional = z.union([https, z.literal("").transform(() => null)]).nullable().default(null);
const Entrega = z.object({
  matriculaId: z.guid(),
  atividadeId: z.guid(),
  texto: z.string().trim().max(20_000).default(""),
  arquivoUrl: linkOpcional,
  respostas: z
    .array(z.object({ questaoId: z.guid(), opcao: z.number().int().min(1).max(8).nullable().default(null), texto: z.string().trim().max(10_000).default(""), arquivoUrl: linkOpcional }))
    .max(200)
    .default([]),
});

/** Entrega de trabalho ou de prova. Prova só com objetivas já volta com a nota. */
export async function enviarAtividade(dados: z.input<typeof Entrega>): Promise<Resultado> {
  const r = Entrega.safeParse(dados);
  if (!r.success) return invalido(r.error);
  const u = await usuarioAtual();
  if (!u) return SEM_LOGIN;
  const db = supabaseAdmin();
  const { data: m } = await db.from("escola_matriculas").select("id").eq("id", r.data.matriculaId).eq("pessoa_id", u.pessoaId).maybeSingle();
  if (!m) return SEM;
  const { error } = await db.rpc("enviar_atividade", {
    p_matricula: m.id, p_atividade: r.data.atividadeId, p_texto: r.data.texto || null, p_arquivo: r.data.arquivoUrl,
    p_respostas: r.data.respostas.map((x) => ({ questao_id: x.questaoId, opcao: x.opcao, texto: x.texto, arquivo_url: x.arquivoUrl })),
  });
  return pronto(error);
}

/** "Já tenho este livro", pra quem comprou antes do app ou no balcão sem se identificar. */
export async function marcarQueTenho(produtoId: string, tenho: boolean): Promise<Resultado> {
  if (!z.guid().safeParse(produtoId).success) return SEM;
  const u = await usuarioAtual();
  if (!u) return SEM_LOGIN;
  const db = supabaseAdmin().from("escola_material_proprio");
  const { error } = tenho
    ? await db.upsert({ pessoa_id: u.pessoaId, produto_id: produtoId, marcado_por: u.pessoaId }, { ignoreDuplicates: true })
    : await db.delete().eq("pessoa_id", u.pessoaId).eq("produto_id", produtoId);
  return pronto(error);
}
