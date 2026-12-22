import "server-only";
import { timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";

/** Confere "Authorization: Bearer <segredo>" sem vazar tempo de comparação. */
export function bearerValido(req: NextRequest, segredo: string | undefined) {
  const enviado = req.headers.get("authorization") ?? "";
  const esperado = `Bearer ${segredo}`;
  return !!segredo && enviado.length === esperado.length && timingSafeEqual(Buffer.from(enviado), Buffer.from(esperado));
}
