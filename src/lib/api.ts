import "server-only";
import { NextResponse } from "next/server";
import { AcessoNegado } from "@/lib/auth";
import { InscricaoError } from "@/lib/inscricao";
import { AsaasError } from "@/lib/asaas/client";

export function responderErro(err: unknown) {
  if (err instanceof AcessoNegado) return NextResponse.json({ error: err.message }, { status: err.status });
  if (err instanceof InscricaoError) return NextResponse.json({ error: err.message }, { status: 422 });
  if (err instanceof AsaasError) {
    console.error("asaas", err.status, err.body);
    return NextResponse.json({ error: `Pagamento: ${err.message}` }, { status: 502 });
  }
  console.error(err);
  return NextResponse.json({ error: "Erro inesperado, tente novamente." }, { status: 500 });
}

export const naoEncontrado = () => NextResponse.json({ error: "Evento não encontrado" }, { status: 404 });
