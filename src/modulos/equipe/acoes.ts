"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { destinosDeAviso, grupoGerido, pedidoDaEquipe, type Grupo } from "@/lib/app/equipe";
import { usuarioAtual, type Usuario } from "@/lib/auth";
import { supervisionaCelula } from "@/lib/celulas/acesso";
import { hojeBR } from "@/lib/datas";
import { termoSeguro } from "@/lib/pessoas";
import { enviarPendentes } from "@/lib/push/servidor";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { publicarComunicado, type Publico } from "@/modulos/comunicados/publicar";
import { PAPEIS } from "./papeis";

export type Resultado = { ok: boolean; erro?: string; aviso?: string } | null;
const SEM = { ok: false, erro: "Sem permissão." };
const erroDe = (m: string) => ({ ok: false, erro: m });

async function avisar(pessoaId: string, tipo: string, titulo: string, corpo: string, url: string, ref: string) {
  await supabaseAdmin().rpc("notificar", { p_pessoa: pessoaId, p_tipo: tipo, p_titulo: titulo, p_corpo: corpo, p_url: url, p_chave: `${tipo}:${ref}:${pessoaId}` });
  await enviarPendentes().catch((e) => console.error("equipe: push fica pro cron", e));
}

// ------------------------------------------------------------- líderes
export interface Achada { id: string; nome: string; detalhe: string | null }

/** Gente da igreja do grupo pelo nome. Só nome e célula: telefone fica com quem tem acesso ao cadastro. */
export async function buscarGente(tipo: string, id: string, termo: string): Promise<Achada[]> {
  const u = await usuarioAtual();
  const g = u && (await grupoGerido(u, tipo, id));
  const t = termoSeguro(termo);
  if (!g || t.length < 3) return [];
  const { data } = await supabaseAdmin().from("pessoas").select("id, nome, vinculos!inner(igreja_id), celula_participantes(ate, celulas(nome))")
    .eq("vinculos.igreja_id", g.igrejaId).is("celula_participantes.ate", null).ilike("nome", `%${t}%`).order("nome").limit(12);
  return (data ?? []).map((p) => ({ id: p.id, nome: p.nome, detalhe: (p.celula_participantes as unknown as { celulas: { nome: string } }[])[0]?.celulas.nome ?? null }));
}

const Definir = z.object({ tipo: z.enum(["rede", "celula", "ministerio", "turma"]), id: z.guid(), pessoa: z.guid("Escolha a pessoa"), papel: z.string(), no_lugar_de: z.guid().or(z.literal("").transform(() => null)).optional() });

export async function definirPapel(_: Resultado, fd: FormData): Promise<Resultado> {
  const r = Definir.safeParse(Object.fromEntries(fd));
  if (!r.success) return erroDe(r.error.issues[0]?.message ?? "Confira os dados.");
  const { tipo, id, pessoa, papel, no_lugar_de } = r.data;
  const u = await usuarioAtual();
  const g = u && (await grupoGerido(u, tipo, id));
  const p = PAPEIS[tipo].find((x) => x.id === papel);
  if (!u || !g || !p) return SEM;
  const db = supabaseAdmin();
  const { data: quem } = await db.from("pessoas").select("nome, vinculos!inner(igreja_id)").eq("id", pessoa).eq("vinculos.igreja_id", g.igrejaId).maybeSingle();
  if (!quem) return erroDe("Essa pessoa não está no cadastro desta igreja.");
  const erro = await GRAVAR[tipo]({ u, g, pessoa, papel, noLugarDe: no_lugar_de ?? null });
  if (erro) return erroDe(erro);
  if (pessoa !== u.pessoaId && !["membro", "anfitriao"].includes(papel)) {
    await avisar(pessoa, "lideranca", `${g.nome}: ${p.nome.toLowerCase()}`, "Você tem uma nova responsabilidade. Toque pra ver.", { celula: "/app/celula", ministerio: "/app/ministerios", turma: "/app/escola", rede: "/app/equipe" }[tipo], `${tipo}:${id}:${papel}:${hojeBR()}`);
  }
  refresh();
  return { ok: true };
}

type Gravar = { u: Usuario; g: Grupo; pessoa: string; papel: string; noLugarDe: string | null };
const GRAVAR: Record<Grupo["tipo"], (x: Gravar) => Promise<string | null>> = {
  async celula({ u, g, pessoa, papel, noLugarDe }) {
    const db = supabaseAdmin();
    // Tirar alguém de uma célula que a pessoa não cuida é com quem cuida de lá
    const { data: atual } = await db.from("celula_participantes").select("celula_id, celulas(nome)").eq("pessoa_id", pessoa).is("ate", null).maybeSingle();
    if (atual && atual.celula_id !== g.id && !(await supervisionaCelula(u, atual.celula_id))) return `Essa pessoa é da célula ${(atual.celulas as unknown as { nome: string }).nome}. Combine com quem cuida de lá.`;
    const { error } = await db.rpc("definir_funcao_celula", { p_celula: g.id, p_pessoa: pessoa, p_funcao: papel, p_no_lugar_de: noLugarDe });
    return error && (error.code === "P0001" ? error.message : "Não deu pra salvar.");
  },
  async ministerio({ g, pessoa, papel, noLugarDe }) {
    const db = supabaseAdmin();
    const { data: ja } = await db.from("ministerio_membros").select("status").eq("ministerio_id", g.id).eq("pessoa_id", pessoa).maybeSingle();
    const { error } = ja && ja.status !== "saiu"
      ? await db.from("ministerio_membros").update({ funcao: papel, ...(papel === "membro" ? {} : { status: "ativo" }) }).eq("ministerio_id", g.id).eq("pessoa_id", pessoa)
      : await db.from("ministerio_membros").upsert({ ministerio_id: g.id, pessoa_id: pessoa, funcao: papel, status: "ativo", desde: hojeBR() });
    if (error) return "Não deu pra salvar.";
    if (noLugarDe && noLugarDe !== pessoa) await db.from("ministerio_membros").update({ funcao: "membro" }).eq("ministerio_id", g.id).eq("pessoa_id", noLugarDe);
    return null;
  },
  async rede({ g, pessoa }) {
    const { error } = await supabaseAdmin().from("estruturas").update({ responsavel_id: pessoa }).eq("id", g.id);
    return error && "Não deu pra salvar.";
  },
  async turma({ g, pessoa, papel }) {
    const db = supabaseAdmin();
    const { error } = papel === "auxiliar"
      ? await db.from("escola_turma_professores").upsert({ turma_id: g.id, pessoa_id: pessoa }, { ignoreDuplicates: true })
      : await db.from("escola_turmas").update({ [`${papel}_id`]: pessoa }).eq("id", g.id);
    return error && "Não deu pra salvar.";
  },
};

/** Tira o papel. Na célula e no ministério a pessoa continua como membro; de lá, tirar de vez é outra ação. */
export async function tirarPapel(_: Resultado, fd: FormData): Promise<Resultado> {
  const r = Definir.omit({ no_lugar_de: true }).safeParse(Object.fromEntries(fd));
  if (!r.success) return erroDe("Confira os dados.");
  const { tipo, id, pessoa, papel } = r.data;
  const u = await usuarioAtual();
  if (!u || !(await grupoGerido(u, tipo, id))) return SEM;
  const db = supabaseAdmin();
  let error: { code?: string; message: string } | null = null;
  if (tipo === "celula") {
    // Membro também sai por aqui, mas pela tela da célula, onde o motivo fica registrado
    ({ error } = await db.rpc("definir_funcao_celula", { p_celula: id, p_pessoa: pessoa, p_funcao: "membro" }));
  } else if (tipo === "ministerio") {
    ({ error } = await db.from("ministerio_membros").update(papel === "membro" ? { status: "saiu" } : { funcao: "membro" }).eq("ministerio_id", id).eq("pessoa_id", pessoa));
  } else if (tipo === "rede") {
    ({ error } = await db.from("estruturas").update({ responsavel_id: null }).eq("id", id).eq("responsavel_id", pessoa));
  } else if (papel === "auxiliar") {
    ({ error } = await db.from("escola_turma_professores").delete().eq("turma_id", id).eq("pessoa_id", pessoa));
  } else if (papel === "professor" || papel === "coordenador") {
    ({ error } = await db.from("escola_turmas").update({ [`${papel}_id`]: null }).eq("id", id).eq(`${papel}_id`, pessoa));
  }
  if (error) return erroDe(error.code === "P0001" ? error.message : "Não deu pra salvar.");
  refresh();
  return { ok: true };
}

// ------------------------------------------------------------- avisos
async function destino(alvo: string, id: string, publico: string) {
  const u = await usuarioAtual();
  const d = u && (await destinosDeAviso(u)).find((x) => x.alvo === alvo && x.id === id);
  return d && d.publicos.includes(publico as Publico) ? { u, d } : null;
}

/** Quantas pessoas recebem, pra mostrar antes de enviar. */
export async function contarPublico(alvo: string, id: string, publico: string): Promise<number | null> {
  const x = await destino(alvo, id, publico);
  if (!x) return null;
  const { count, error } = await supabaseAdmin()
    .rpc("publico_do_comunicado", { p_igreja: x.d.igrejaId, p_alvo: alvo, p_alvo_id: alvo === "igreja" ? null : id, p_publico: publico }, { count: "exact" }).limit(1);
  return error ? null : count;
}

const Aviso = z.object({
  alvo: z.string(), id: z.guid(), publico: z.string(),
  titulo: z.string().trim().min(3, "Dê um título").max(80), texto: z.string().trim().min(3, "Escreva o aviso").max(1000),
  url: z.url({ protocol: /^https$/, error: "O link precisa começar com https://" }).max(500).or(z.literal("").transform(() => null)),
});

export async function enviarAviso(_: Resultado, fd: FormData): Promise<Resultado> {
  const r = Aviso.safeParse(Object.fromEntries(fd));
  if (!r.success) return erroDe(r.error.issues[0]?.message ?? "Confira os dados.");
  const { alvo, id, publico, ...msg } = r.data;
  const x = await destino(alvo, id, publico);
  if (!x) return SEM;
  try {
    const { destinatarios: n } = await publicarComunicado({ igrejaId: x.d.igrejaId, alvo: x.d.alvo, alvoId: alvo === "igreja" ? null : id, publico: publico as Publico, ...msg, autorId: x.u.pessoaId });
    refresh();
    return { ok: true, aviso: n === 1 ? "Enviado pra 1 pessoa" : `Enviado pra ${n} pessoas` };
  } catch (e) {
    console.error("aviso", e);
    return erroDe("Não deu pra enviar. Tente de novo.");
  }
}

// ------------------------------------------------------------- pedidos
const Resposta = z.object({ id: z.guid(), acao: z.enum(["assumir", "concluir", "recusar"]), resposta: z.string().trim().max(2000).optional().transform((v) => v || null) });

export async function responderPedido(_: Resultado, fd: FormData): Promise<Resultado> {
  const r = Resposta.safeParse(Object.fromEntries(fd));
  if (!r.success) return erroDe("Confira os dados.");
  const { id, acao, resposta } = r.data;
  const u = await usuarioAtual();
  const s = u && (await pedidoDaEquipe(u, id));
  if (!u || !s) return erroDe("Esse pedido já foi resolvido.");
  const db = supabaseAdmin();
  if (acao === "assumir") {
    // Dois líderes tocando juntos: fica com o primeiro
    const { data } = await db.from("solicitacoes").update({ status: "em_andamento", responsavel_id: u.pessoaId }).eq("id", id).eq("status", "aberta").select("id");
    refresh();
    return data?.length ? { ok: true } : erroDe("Outra pessoa já pegou.");
  }
  if (s.tipo === "conta" && acao === "concluir") {
    const { error } = await db.rpc("unir_conta", { p_solicitacao: id, p_por: u.pessoaId });
    if (error) return erroDe(error.code === "P0001" ? error.message : "Não deu pra juntar os cadastros.");
    refresh();
    return { ok: true };
  }
  const { data: mudou } = await db.from("solicitacoes").update({ status: acao === "concluir" ? "concluida" : "recusada", responsavel_id: u.pessoaId, resposta }).eq("id", id).in("status", ["aberta", "em_andamento"]).select("id");
  if (!mudou?.length) return erroDe("Esse pedido já foi resolvido.");
  if (s.tipo === "servir" && acao === "concluir") {
    const { data: ja } = await db.from("ministerio_membros").select("status").eq("ministerio_id", s.ministerio_id!).eq("pessoa_id", s.pessoa.id).maybeSingle();
    if (!ja || ja.status === "saiu") {
      const { error } = await db.from("ministerio_membros").upsert({ ministerio_id: s.ministerio_id!, pessoa_id: s.pessoa.id, funcao: "membro", status: "ativo", desde: hojeBR() });
      if (error) return erroDe("Não deu pra pôr no ministério.");
    }
  }
  // Recusa de conta não avisa: a pessoa nem sabe que a conferência existiu
  if (s.tipo !== "conta") {
    const servir = s.tipo === "servir";
    await avisar(s.pessoa.id, "resposta", servir && acao === "concluir" ? `Você entrou: ${s.ministerio?.nome}` : "Sua igreja respondeu", "Toque pra ver.", servir ? "/app/ministerios" : "/app/cuidado", id);
  }
  refresh();
  return { ok: true };
}
