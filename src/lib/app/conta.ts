import "server-only";
import { usuarioAtual } from "@/lib/auth";
import { dependentes } from "@/lib/app/membro";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { supabaseServer } from "@/lib/supabase/server";

/** Quem está comprando está logado? Rotas públicas (inscrição, loja) usam pra comprar no nome dela. */
export async function contaLogada() {
  const u = await usuarioAtual();
  return u && { pessoaId: u.pessoaId, dependentes: (await dependentes(u.pessoaId)).map((d) => d.id) };
}

/**
 * Login confirmado por código ou link no e-mail? Senha sozinha não prova que o e-mail é da
 * pessoa (o projeto pode estar sem confirmação), então não serve pra achar cadastro.
 */
export async function sessaoNova() {
  const sb = await supabaseServer();
  const { data } = await sb.auth.getUser();
  if (!data.user?.email) return null;
  const { data: c } = await sb.auth.getClaims();
  const metodos = ((c?.claims.amr ?? []) as { method: string }[]).map((m) => (typeof m === "string" ? m : m.method));
  const provado = metodos.some((m) => ["otp", "magiclink", "email/signup"].includes(m));
  return { authId: data.user.id, email: data.user.email.toLowerCase(), provado };
}

/** Liga a conta ao cadastro que tem o mesmo e-mail. Devolve se ligou. Quem tem acesso de equipe não entra por aqui. */
export async function ligarPorEmail(s: NonNullable<Awaited<ReturnType<typeof sessaoNova>>>) {
  if (!s.provado) return false;
  const db = supabaseAdmin();
  const { data: achadas } = await db.from("pessoas").select("id, acessos!acessos_pessoa_id_fkey(id)").eq("email", s.email).is("auth_user_id", null).limit(2);
  if (achadas?.length !== 1 || achadas[0].acessos.length) return false;
  const { data } = await db.from("pessoas").update({ auth_user_id: s.authId }).eq("id", achadas[0].id).is("auth_user_id", null).select("id");
  return !!data?.length;
}
