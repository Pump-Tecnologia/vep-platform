import "server-only";
import { supabaseServer } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";

/**
 * Pessoa logada (id em `pessoas`). Provisório até o src/lib/auth.ts da
 * operação do Power Camp entrar na main; depois trocar por usuarioAtual().
 * Fora de produção, DEV_AUTH_PESSOA_ID simula o login.
 */
export async function pessoaAtualId(): Promise<string | null> {
  if (process.env.NODE_ENV !== "production" && process.env.DEV_AUTH_PESSOA_ID) {
    return process.env.DEV_AUTH_PESSOA_ID;
  }
  const sb = await supabaseServer();
  const { data } = await sb.auth.getUser();
  if (!data.user) return null;
  const { data: pessoa } = await supabaseAdmin()
    .from("pessoas")
    .select("id")
    .eq("auth_user_id", data.user.id)
    .maybeSingle();
  return pessoa?.id ?? null;
}
