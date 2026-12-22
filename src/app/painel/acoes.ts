"use server";

import { cookies } from "next/headers";
import { refresh } from "next/cache";
import { usuarioAtual } from "@/lib/auth";
import { COOKIE_IGREJA } from "@/lib/painel";

/** Igreja escolhida no topo do painel. Vazio = todas. Só filtra listas: não dá permissão nenhuma. */
export async function escolherIgreja(id: string) {
  const u = await usuarioAtual();
  const jar = await cookies();
  if (id && u?.permissoes[id]) jar.set(COOKIE_IGREJA, id, { path: "/", httpOnly: true, sameSite: "lax", maxAge: 60 * 60 * 24 * 365 });
  else jar.delete(COOKIE_IGREJA);
  refresh();
}
