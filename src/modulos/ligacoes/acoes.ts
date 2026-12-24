"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { usuarioAtual } from "@/lib/auth";
import { estruturasDe } from "@/lib/celulas/acesso";
import { hojeBR } from "@/lib/datas";
import { cuidaDaCelula } from "@/lib/ligacoes";
import { lideraMinisterio } from "@/lib/ministerios/acesso";
import { pode } from "@/lib/permissoes";
import { supabaseAdmin } from "@/lib/supabase/admin";

export type Resultado = { ok: boolean; erro?: string } | null;

const SEM_LOGIN = { ok: false, erro: "Faça login de novo." };
const SEM = { ok: false, erro: "Sem permissão." };
const campos = (fd: FormData) => Object.fromEntries(fd);
const invalido = (e: z.ZodError) => ({ ok: false, erro: e.issues[0]?.message ?? "Confira os campos." });
const vazio = (v: unknown) => (v === "" || v === undefined ? null : v);
const idOpcional = z.preprocess(vazio, z.guid().nullable());
const opcional = (max: number) => z.string().trim().max(max).default("").transform((t) => t || null);

/** As regras do banco falam português ("LIGACAO: ..."; matrícula vem como "ESCOLA: ..."). */
function pronto(error: { message: string } | null): Resultado {
  if (error) {
    const regra = error.message.match(/^(?:LIGACAO|ESCOLA): ([\s\S]+)$/)?.[1];
    return { ok: false, erro: regra ? regra[0].toUpperCase() + regra.slice(1) : "Não deu pra salvar. Tente de novo." };
  }
  refresh();
  return { ok: true };
}

/** Manda a pessoa pra fila do líder de uma célula. Vindo de um evento, ela precisa estar inscrita nele. */
export async function encaminharPessoa(_: Resultado, fd: FormData): Promise<Resultado> {
  const r = z.object({ pessoaId: z.guid(), celulaId: z.guid("Escolha a célula."), eventoId: idOpcional, notas: opcional(1000) }).safeParse(campos(fd));
  if (!r.success) return invalido(r.error);
  const u = await usuarioAtual();
  if (!u) return SEM_LOGIN;
  const { pessoaId, celulaId, eventoId, notas } = r.data;
  const db = supabaseAdmin();
  const { data: c } = await db.from("celulas").select("igreja_id").eq("id", celulaId).maybeSingle();
  if (!c || !pode(u.permissoes, c.igreja_id, "pessoas.cuidar")) return SEM;
  const { data: daIgreja } = eventoId
    ? await db.from("inscricoes").select("id, eventos!inner(igreja_id)").eq("evento_id", eventoId).eq("pessoa_id", pessoaId).eq("status", "confirmada").eq("eventos.igreja_id", c.igreja_id).limit(1)
    : await db.from("vinculos").select("pessoa_id").eq("pessoa_id", pessoaId).eq("igreja_id", c.igreja_id);
  if (!daIgreja?.length) return SEM;
  const { error } = await db.rpc("encaminhar_para_celula", { p_pessoa: pessoaId, p_celula: celulaId, p_por: u.pessoaId, p_evento: eventoId, p_notas: notas });
  return pronto(error);
}

/** O líder indica alguém da célula pra uma escola ou um ministério. */
export async function indicarPessoa(_: Resultado, fd: FormData): Promise<Resultado> {
  const r = z
    .object({ pessoaId: z.guid(), celulaId: z.guid(), escolaId: idOpcional, ministerioId: idOpcional, motivo: opcional(1000) })
    .refine((d) => !d.escolaId !== !d.ministerioId, "Escolha uma escola ou um ministério.")
    .safeParse(campos(fd));
  if (!r.success) return invalido(r.error);
  const u = await usuarioAtual();
  if (!u) return SEM_LOGIN;
  const d = r.data;
  if (!(await cuidaDaCelula(u, d.celulaId))) return SEM;
  const { error } = await supabaseAdmin().rpc("indicar_pessoa", {
    p_pessoa: d.pessoaId, p_celula: d.celulaId, p_escola: d.escolaId, p_ministerio: d.ministerioId, p_por: u.pessoaId, p_motivo: d.motivo,
  });
  return pronto(error);
}

/** Aceitar já coloca a pessoa na turma ou no ministério. Recusar pede o motivo, que volta pro líder. */
export async function responderIndicacao(_: Resultado, fd: FormData): Promise<Resultado> {
  const r = z
    .object({ id: z.guid(), aceitar: z.enum(["1", "0"]), turmaId: idOpcional, resposta: opcional(1000) })
    .refine((d) => d.aceitar === "1" || d.resposta, "Conte pro líder por que agora não dá.")
    .safeParse(campos(fd));
  if (!r.success) return invalido(r.error);
  const u = await usuarioAtual();
  if (!u) return SEM_LOGIN;
  const db = supabaseAdmin();
  const { data: i } = await db.from("indicacoes").select("igreja_id, ministerio_id").eq("id", r.data.id).maybeSingle();
  const responde = i && (i.ministerio_id ? await lideraMinisterio(u.pessoaId, i.ministerio_id) : pode(u.permissoes, i.igreja_id, "escola.editar"));
  if (!responde) return SEM;
  const { error } = await db.rpc("responder_indicacao", {
    p_indicacao: r.data.id, p_por: u.pessoaId, p_aceitar: r.data.aceitar === "1", p_resposta: r.data.resposta, p_turma: r.data.turmaId,
  });
  return pronto(error);
}

/** Batismo, com data quando alguém lembra. Desmarcar apaga a data. */
export async function registrarBatismo(_: Resultado, fd: FormData): Promise<Resultado> {
  const r = z
    .object({ pessoaId: z.guid(), batizado: z.enum(["1", "0"]), data: z.preprocess(vazio, z.iso.date("Confira a data.").nullable()) })
    .refine((d) => !d.data || d.data <= hojeBR(), "O batismo não pode ser no futuro.")
    .safeParse(campos(fd));
  if (!r.success) return invalido(r.error);
  const u = await usuarioAtual();
  if (!u) return SEM_LOGIN;
  const db = supabaseAdmin();
  const { data: vinculos } = await db.from("vinculos").select("igreja_id").eq("pessoa_id", r.data.pessoaId);
  if (!vinculos?.some((v) => pode(u.permissoes, v.igreja_id, ["pessoas.editar", "pessoas.cuidar"]))) return SEM;
  const batizado = r.data.batizado === "1";
  const { error } = await db.from("pessoas").update({ batizado, batizado_em: batizado ? r.data.data : null }).eq("id", r.data.pessoaId);
  return pronto(error);
}

const meta = z.coerce.number("Diga quantos membros.").int().min(3, "A meta mínima é 3.").max(200);

/** Números da igreja inteira: o que conta como frequente e quando a célula está pronta. */
export async function salvarMetas(_: Resultado, fd: FormData): Promise<Resultado> {
  const r = z
    .object({ igrejaId: z.guid(), presencas: z.coerce.number().int().min(1).max(20), membros: meta, escola: z.enum(["nao", "matriculado", "concluido"]) })
    .safeParse(campos(fd));
  if (!r.success) return invalido(r.error);
  const u = await usuarioAtual();
  if (!u) return SEM_LOGIN;
  if (!pode(u.permissoes, r.data.igrejaId, "celulas.editar")) return SEM;
  // upsert só nestas colunas: os outros números da igreja ficam como estão
  const { error } = await supabaseAdmin().from("celulas_parametros").upsert(
    { igreja_id: r.data.igrejaId, frequente_presencas: r.data.presencas, multiplicar_membros: r.data.membros, multiplicar_escola: r.data.escola },
    { onConflict: "igreja_id" },
  );
  return pronto(error);
}

/** Meta de uma rede ou supervisão. Vazio volta a herdar de cima. O responsável pela rede também muda. */
export async function salvarMetaDaRede(_: Resultado, fd: FormData): Promise<Resultado> {
  const r = z.object({ estruturaId: z.guid(), membros: z.preprocess(vazio, meta.nullable()) }).safeParse(campos(fd));
  if (!r.success) return invalido(r.error);
  const u = await usuarioAtual();
  if (!u) return SEM_LOGIN;
  const db = supabaseAdmin();
  const { data: e } = await db.from("estruturas").select("igreja_id").eq("id", r.data.estruturaId).maybeSingle();
  if (!e || !(pode(u.permissoes, e.igreja_id, "celulas.editar") || (await estruturasDe(u.pessoaId)).includes(r.data.estruturaId))) return SEM;
  const { error } = await db.from("estruturas").update({ meta_membros: r.data.membros }).eq("id", r.data.estruturaId);
  return pronto(error);
}
