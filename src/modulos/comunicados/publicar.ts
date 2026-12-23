import "server-only";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { enviarPendentes } from "@/lib/push/servidor";

export type Alvo = "igreja" | "rede" | "celula" | "ministerio" | "evento" | "turma";
/** confirmados e pendentes: evento. lideres: igreja, rede, célula e ministério. */
export type Publico = "todos" | "confirmados" | "pendentes" | "lideres";

export interface Comunicado {
  igrejaId: string;
  alvo: Alvo;
  /** null só quando o alvo é a igreja. */
  alvoId: string | null;
  publico?: Publico;
  titulo: string;
  texto: string;
  /** https:// ou caminho do app (/app/...). */
  url?: string | null;
  autorId: string;
}

/**
 * Grava o comunicado, põe no mural de quem recebe e manda o push na hora.
 * NÃO confere permissão: quem chama confere. destinatarios conta todo mundo que
 * o aviso alcança; push só chega em quem tem conta e ligou os lembretes.
 */
export async function publicarComunicado(c: Comunicado): Promise<{ id: string; destinatarios: number }> {
  const { data, error } = await supabaseAdmin()
    .rpc("publicar_comunicado", {
      p_igreja: c.igrejaId, p_alvo: c.alvo, p_alvo_id: c.alvoId, p_publico: c.publico ?? "todos",
      p_titulo: c.titulo, p_texto: c.texto, p_url: c.url ?? null, p_autor: c.autorId,
    })
    .single<{ id: string; destinatarios: number }>();
  if (error) throw error;
  // Se o envio falhar agora, o cron de 15 min manda: o aviso já está gravado
  await enviarPendentes().catch((e) => console.error("comunicado: push fica pro cron", e));
  return data;
}
