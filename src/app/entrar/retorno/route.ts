import { NextResponse, type NextRequest } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";

/** Quem tocou no link do e-mail em vez de digitar o código. */
export async function GET(req: NextRequest) {
  const codigo = req.nextUrl.searchParams.get("code");
  if (codigo) {
    const { error } = await (await supabaseServer()).auth.exchangeCodeForSession(codigo);
    if (!error) return NextResponse.redirect(new URL("/entrar", req.url));
  }
  return NextResponse.redirect(new URL("/login?motivo=link", req.url));
}
