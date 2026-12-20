import "server-only";
import { usuarioAtual } from "@/lib/auth";

/** Id em `pessoas` do usuário logado (login comum do app; DEV_AUTH_PESSOA_ID fora de produção). */
export async function pessoaAtualId(): Promise<string | null> {
  return (await usuarioAtual())?.pessoaId ?? null;
}
