import "server-only";
import { notFound } from "next/navigation";
import { exigirEquipePagina } from "@/lib/auth";
import { igrejaPorId } from "@/lib/loja/catalogo";

/** Página da equipe da loja: igreja existe e o usuário é vendedor (ou admin) dela. */
export async function exigirLojaPagina(igrejaId: string) {
  const igreja = await igrejaPorId(igrejaId);
  if (!igreja) notFound();
  const usuario = await exigirEquipePagina(igreja.id, ["vendedor"]);
  return { igreja, usuario };
}
