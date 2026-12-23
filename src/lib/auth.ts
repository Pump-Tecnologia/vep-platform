import "server-only";
import { cache } from "react";
import { redirect, notFound } from "next/navigation";
import { connection } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";
import { conferirChaveServico, supabaseAdmin } from "@/lib/supabase/admin";
import { igrejasCom, pode, type Permissao, type Permissoes } from "@/lib/permissoes";

export interface Usuario {
  pessoaId: string;
  nome: string;
  /** Vêm dos perfis (tabelas perfis/acessos). Liderança de rede/ministério é à parte. */
  permissoes: Permissoes;
}

/**
 * Atalho SÓ para desenvolvimento local sem Supabase Auth: DEV_AUTH_PESSOA_ID.
 * Ignorado em produção.
 */
function pessoaDev() {
  if (process.env.NODE_ENV === "production") return null;
  return process.env.DEV_AUTH_PESSOA_ID || null;
}

/** Por que alguém logado não entrou na área da equipe (aparece na tela de login). */
export type MotivoSemAcesso = "sem-cadastro" | "erro-servidor";

/** Usuário logado (ou null). Lê a sessão: chamar dentro de <Suspense> ou em route handler. */
export async function usuarioAtual(): Promise<Usuario | null> {
  return (await lerUsuario()).usuario;
}

/** Uma leitura por request, mesmo com menu, página e ações perguntando. */
export const lerUsuario = cache(async (): Promise<{ usuario: Usuario | null; motivo?: MotivoSemAcesso }> => {
  // Sempre na hora do request: o cliente do Supabase lê Date.now() e o Next 16
  // reclama ("unstable value while prerendering") se isso cair no pré-render.
  await connection();
  // Lê a sessão (cookies) ANTES de tocar no banco: assim o Next trata a página como
  // dinâmica e não tenta pré-renderizar no build (onde não há env do Supabase).
  let filtro: { col: "id" | "auth_user_id"; val: string } | null = null;

  const dev = pessoaDev();
  if (dev) filtro = { col: "id", val: dev };
  else {
    const sb = await supabaseServer();
    const { data } = await sb.auth.getUser();
    if (data.user) filtro = { col: "auth_user_id", val: data.user.id };
  }
  if (!filtro) return { usuario: null };

  const chave = conferirChaveServico();
  if (chave !== "ok" && chave !== "desconhecida") {
    console.error(`auth: SUPABASE_SERVICE_ROLE_KEY ${chave}`);
    return { usuario: null, motivo: "erro-servidor" };
  }

  const { data: pessoa, error } = await supabaseAdmin()
    .from("pessoas")
    .select("id, nome")
    .eq(filtro.col, filtro.val)
    .maybeSingle();
  if (error) {
    console.error("auth: falha ao ler pessoa", error.code, error.message);
    return { usuario: null, motivo: "erro-servidor" };
  }
  if (!pessoa) return { usuario: null, motivo: "sem-cadastro" };

  const { data: linhas, error: erroAcessos } = await supabaseAdmin().rpc("acessos_efetivos", { p_pessoa: pessoa.id });
  if (erroAcessos) {
    console.error("auth: falha ao ler acessos", erroAcessos.code, erroAcessos.message);
    return { usuario: null, motivo: "erro-servidor" };
  }
  const permissoes: Permissoes = {};
  for (const l of (linhas ?? []) as { igreja_id: string; permissao: string }[]) (permissoes[l.igreja_id] ??= []).push(l.permissao);
  return { usuario: { pessoaId: pessoa.id, nome: pessoa.nome, permissoes } };
});

/** Pessoa logada, com qualquer nível de acesso. Deslogado vai pro login. */
export async function exigirLogin(): Promise<Usuario> {
  const { usuario, motivo } = await lerUsuario();
  // Conta nova sem cadastro: /entrar liga pelo e-mail ou leva pra completar. Erro do servidor volta pro login explicando.
  if (motivo === "sem-cadastro") redirect("/entrar");
  if (!usuario) redirect(motivo ? `/login?motivo=${motivo}` : "/login");
  return usuario;
}

/**
 * Páginas do painel: exige alguma das permissões. Com igrejaId, naquela igreja;
 * sem, em qualquer uma. 404 se não tiver (não revela que existe).
 */
export async function exigirPermissao(quais: Permissao | Permissao[], igrejaId?: string) {
  const u = await exigirLogin();
  if (igrejaId ? !pode(u.permissoes, igrejaId, quais) : !igrejasCom(u.permissoes, quais).length) notFound();
  return u;
}

export class AcessoNegado extends Error {
  constructor(public status: 401 | 403) {
    super(status === 401 ? "Faça login." : "Sem permissão.");
  }
}

/** Para route handlers. */
export async function exigirPermissaoApi(igrejaId: string, quais: Permissao | Permissao[]) {
  const u = await usuarioAtual();
  if (!u) throw new AcessoNegado(401);
  if (!pode(u.permissoes, igrejaId, quais)) throw new AcessoNegado(403);
  return u;
}

/** Busca o evento e devolve com a igreja, para checar permissão. */
export async function eventoDaEquipe(eventoId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(eventoId)) return null;
  const { data } = await supabaseAdmin().from("eventos").select("*").eq("id", eventoId).maybeSingle();
  return data;
}
