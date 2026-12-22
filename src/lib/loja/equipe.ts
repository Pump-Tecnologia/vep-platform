import "server-only";
import { notFound } from "next/navigation";
import { exigirPermissao } from "@/lib/auth";
import type { Permissao } from "@/lib/permissoes";
import { igrejaPorId } from "@/lib/loja/catalogo";

/** Página da equipe da loja: igreja existe e o usuário tem a permissão nela. */
export async function exigirLojaPagina(igrejaId: string, quais: Permissao | Permissao[]) {
  const igreja = await igrejaPorId(igrejaId);
  if (!igreja) notFound();
  const usuario = await exigirPermissao(quais, igreja.id);
  return { igreja, usuario };
}
