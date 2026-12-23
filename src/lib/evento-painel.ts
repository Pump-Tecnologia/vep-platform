import "server-only";
import { notFound } from "next/navigation";
import { eventoDaEquipe, exigirPermissao, usuarioAtual } from "@/lib/auth";
import { pode, type Permissao } from "@/lib/permissoes";

/** Evento aberto no painel: carrega, confere a permissão na igreja dele e devolve um "pode" pronto. */
export async function eventoDoPainel(id: string, quais: Permissao | Permissao[]) {
  const evento = await eventoDaEquipe(id);
  if (!evento) notFound();
  const u = await exigirPermissao(quais, evento.igreja_id);
  return { evento, u, p: (q: Permissao | Permissao[]) => pode(u.permissoes, evento.igreja_id, q) };
}

/** Pras actions: quem pode mexer no evento. null = sem permissão. */
export async function editorDoEvento(id: string) {
  const [u, evento] = await Promise.all([usuarioAtual(), eventoDaEquipe(id)]);
  return u && evento && pode(u.permissoes, evento.igreja_id, "eventos.editar") ? { u, evento } : null;
}
