import "server-only";
import { createClient } from "@supabase/supabase-js";

/**
 * Cliente com service role. Usar SOMENTE no servidor, em rotas que já
 * validaram a entrada (inscrição pública, webhook Asaas). Ignora RLS.
 */
/**
 * Chave secreta: SUPABASE_SERVICE_ROLE_KEY (legada, criada pela integração Vercel+Supabase)
 * ou SUPABASE_SECRET_KEY (formato novo sb_secret_), o que existir.
 */
function chaveServico() {
  return (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY)?.trim();
}

export function supabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = chaveServico();
  if (!url || !key) throw new Error("Supabase não configurado (URL/SERVICE_ROLE_KEY)");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

/**
 * Diz se SUPABASE_SERVICE_ROLE_KEY parece mesmo a chave secreta (sem expor o valor).
 * Erro comum: colar a chave pública (anon/publishable) no lugar dela; aí o servidor
 * não enxerga nada por causa do RLS e o login "volta" pra tela de entrar.
 */
export function conferirChaveServico(): "ok" | "ausente" | "chave-publica" | "desconhecida" {
  const key = chaveServico();
  if (!key) return "ausente";
  if (key.startsWith("sb_secret_")) return "ok";
  if (key.startsWith("sb_publishable_")) return "chave-publica";
  const partes = key.split(".");
  if (partes.length === 3) {
    try {
      const role = JSON.parse(Buffer.from(partes[1], "base64url").toString()).role;
      return role === "service_role" ? "ok" : "chave-publica";
    } catch {
      return "desconhecida";
    }
  }
  return "desconhecida";
}
