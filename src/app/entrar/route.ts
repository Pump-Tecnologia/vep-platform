import { NextResponse, type NextRequest } from "next/server";
import { lerUsuario } from "@/lib/auth";
import { acessoPainel } from "@/lib/painel";

/** Depois do login: quem tem acesso à gestão cai no painel, o resto no app. */
export async function GET(req: NextRequest) {
  const { usuario, motivo } = await lerUsuario();
  const destino = !usuario ? (motivo ? `/login?motivo=${motivo}` : "/login") : (await acessoPainel(usuario)).areas.size ? "/painel" : "/app";
  return NextResponse.redirect(new URL(destino, req.url));
}
