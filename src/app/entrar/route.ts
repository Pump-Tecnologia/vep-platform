import { NextResponse, type NextRequest } from "next/server";
import { lerUsuario } from "@/lib/auth";
import { ligarPorEmail, sessaoNova } from "@/lib/app/conta";
import { acessoPainel } from "@/lib/painel";

/**
 * Depois do login. No celular todo mundo cai no app; no computador, quem tem gestão cai no
 * painel. Conta sem cadastro é ligada pelo e-mail confirmado ou vai completar os dados.
 */
export async function GET(req: NextRequest) {
  const ir = (destino: string) => NextResponse.redirect(new URL(destino, req.url));
  const { usuario, motivo } = await lerUsuario();
  if (motivo === "sem-cadastro") {
    const s = await sessaoNova();
    return ir(s && (await ligarPorEmail(s)) ? "/app" : "/bem-vindo");
  }
  if (!usuario) return ir(motivo ? `/login?motivo=${motivo}` : "/login");
  const celular = /android.+mobile|iphone|ipod/i.test(req.headers.get("user-agent") ?? "");
  return ir(!celular && (await acessoPainel(usuario)).areas.size ? "/painel" : "/app");
}
