import "server-only";
import { redirect, notFound } from "next/navigation";
import { connection } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";
import { conferirChaveServico, supabaseAdmin } from "@/lib/supabase/admin";

export type Papel = "admin" | "secretaria" | "financeiro" | "vendedor" | "checkin";

export interface Usuario {
  pessoaId: string;
  nome: string;
  papeis: { igreja_id: string; papel: Papel }[];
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

async function lerUsuario(): Promise<{ usuario: Usuario | null; motivo?: MotivoSemAcesso }> {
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
    .select("id, nome, papeis(igreja_id, papel)")
    .eq(filtro.col, filtro.val)
    .maybeSingle();
  if (error) {
    console.error("auth: falha ao ler pessoa", error.code, error.message);
    return { usuario: null, motivo: "erro-servidor" };
  }
  if (!pessoa) return { usuario: null, motivo: "sem-cadastro" };
  return { usuario: { pessoaId: pessoa.id, nome: pessoa.nome, papeis: (pessoa.papeis ?? []) as Usuario["papeis"] } };
}

export function temPapel(u: Usuario, igrejaId: string, papeis: Papel[]) {
  return u.papeis.some((p) => p.igreja_id === igrejaId && (p.papel === "admin" || papeis.includes(p.papel)));
}

export function igrejasDaEquipe(u: Usuario) {
  return [...new Set(u.papeis.map((p) => p.igreja_id))];
}

/** Para páginas: manda pro login se deslogado; 404 se sem papel (não revela que existe). */
export async function exigirEquipePagina(igrejaId?: string, papeis: Papel[] = []) {
  const { usuario: u, motivo } = await lerUsuario();
  // Logado mas sem acesso: volta pro login explicando o porquê (senão parece que "não entrou")
  if (!u) redirect(motivo ? `/login?motivo=${motivo}` : "/login");
  if (igrejaId ? !temPapel(u, igrejaId, papeis) : u.papeis.length === 0) notFound();
  return u;
}

export class AcessoNegado extends Error {
  constructor(public status: 401 | 403) {
    super(status === 401 ? "Faça login." : "Sem permissão.");
  }
}

/** Para route handlers. */
export async function exigirEquipeApi(igrejaId: string, papeis: Papel[]) {
  const u = await usuarioAtual();
  if (!u) throw new AcessoNegado(401);
  if (!temPapel(u, igrejaId, papeis)) throw new AcessoNegado(403);
  return u;
}

/** Busca o evento e devolve com a igreja, para checar permissão. */
export async function eventoDaEquipe(eventoId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(eventoId)) return null;
  const { data } = await supabaseAdmin().from("eventos").select("*").eq("id", eventoId).maybeSingle();
  return data;
}
