import { NextResponse, connection } from "next/server";
import { conferirChaveServico, supabaseAdmin } from "@/lib/supabase/admin";

/**
 * Diagnóstico da configuração (sem mostrar nenhum valor secreto).
 * Abrir /api/saude no navegador quando algo de login/banco não funcionar.
 */
export async function GET() {
  await connection(); // sempre na hora, nunca pré-renderizado no build
  const url = !!process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = !!process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const chave = conferirChaveServico();
  let banco: string = "nao-testado";
  if (url && (chave === "ok" || chave === "desconhecida")) {
    const { count, error } = await supabaseAdmin().from("organizacoes").select("id", { count: "exact", head: true });
    banco = error ? `falhou (${error.code || error.message || "sem resposta"})` : `ok (${count ?? 0} organização)`;
  }
  return NextResponse.json(
    {
      supabase_url: url ? "ok" : "ausente",
      chave_publica: anon ? "ok" : "ausente",
      chave_secreta: chave,
      banco,
      asaas: process.env.ASAAS_API_KEY ? "configurado" : "ausente",
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
