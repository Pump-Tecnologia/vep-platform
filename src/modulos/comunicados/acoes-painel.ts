"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { usuarioAtual } from "@/lib/auth";
import { editorDoEvento } from "@/lib/evento-painel";
import { lideraMinisterio } from "@/lib/ministerios/acesso";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { publicarComunicado } from "./publicar";

export type ResultadoEnvio = { ok: boolean; erro?: string; aviso?: string } | null;

const schema = z.object({
  alvo: z.enum(["evento", "ministerio"]),
  alvo_id: z.guid(),
  publico: z.enum(["todos", "confirmados", "pendentes", "lideres"]),
  titulo: z.string().trim().min(3, "Dê um título").max(80),
  texto: z.string().trim().min(3, "Escreva a mensagem").max(1000),
});

/** Comunicado do evento ou do ministério: fica no app e sai como notificação. */
export async function enviarComunicado(_: ResultadoEnvio, fd: FormData): Promise<ResultadoEnvio> {
  const r = schema.safeParse(Object.fromEntries(fd));
  if (!r.success) return { ok: false, erro: r.error.issues[0]?.message };
  const { alvo, alvo_id, ...msg } = r.data;
  const u = await usuarioAtual();
  if (!u) return { ok: false, erro: "Entre de novo." };
  let igrejaId: string | undefined;
  if (alvo === "evento") igrejaId = (await editorDoEvento(alvo_id))?.evento.igreja_id;
  else if (await lideraMinisterio(u.pessoaId, alvo_id)) {
    igrejaId = (await supabaseAdmin().from("ministerios").select("igreja_id").eq("id", alvo_id).single()).data?.igreja_id;
  }
  if (!igrejaId) return { ok: false, erro: "Sem permissão." };
  const { destinatarios } = await publicarComunicado({ igrejaId, alvo, alvoId: alvo_id, ...msg, url: null, autorId: u.pessoaId });
  refresh();
  return { ok: true, aviso: destinatarios === 1 ? "Enviado pra 1 pessoa" : `Enviado pra ${destinatarios} pessoas` };
}
