"use server";

import { randomUUID } from "node:crypto";
import { refresh } from "next/cache";
import { z } from "zod";
import { usuarioAtual } from "@/lib/auth";
import { corIdentidade, imagemIdentidade } from "@/lib/identidade";
import { igrejasCom, pode } from "@/lib/permissoes";
import { supabaseAdmin } from "@/lib/supabase/admin";

export type Resultado = { ok: boolean; erro?: string; url?: string } | null;

/** Guarda a imagem já reduzida pelo navegador. Quem cuida de evento, rede ou escola pode enviar. */
export async function enviarImagem(fd: FormData): Promise<Resultado> {
  const u = await usuarioAtual();
  if (!u) return { ok: false, erro: "Faça login de novo." };
  if (!(["eventos.editar", "celulas.editar", "escola.editar"] as const).some((p) => igrejasCom(u.permissoes, p).length)) return { ok: false, erro: "Sem permissão." };
  const arquivo = fd.get("arquivo");
  if (!(arquivo instanceof File) || arquivo.size > 1_000_000) return { ok: false, erro: "Imagem grande demais." };
  const bytes = Buffer.from(await arquivo.arrayBuffer());
  // O navegador manda sempre JPEG; confere pelo conteúdo, não pelo nome
  if (bytes.subarray(0, 3).toString("hex") !== "ffd8ff") return { ok: false, erro: "Envie uma foto ou imagem." };
  const pasta = supabaseAdmin().storage.from("identidade");
  const nome = `${randomUUID()}.jpg`;
  const { error } = await pasta.upload(nome, bytes, { contentType: "image/jpeg", cacheControl: "31536000" });
  if (error) return { ok: false, erro: "Não deu pra enviar. Tente de novo." };
  return { ok: true, url: pasta.getPublicUrl(nome).data.publicUrl };
}

const Escola = z.object({ id: z.guid(), cor: corIdentidade, capa_url: imagemIdentidade });

/** Cor e imagem da escola. Vale pra todas as turmas dela. */
export async function salvarIdentidadeEscola(_: Resultado, fd: FormData): Promise<Resultado> {
  const u = await usuarioAtual();
  if (!u) return { ok: false, erro: "Faça login de novo." };
  const r = Escola.safeParse(Object.fromEntries(fd));
  if (!r.success) return { ok: false, erro: r.error.issues[0]?.message };
  const { id, ...identidade } = r.data;
  const db = supabaseAdmin();
  const { data: e } = await db.from("escolas").select("igreja_id").eq("id", id).maybeSingle();
  if (!e || !pode(u.permissoes, e.igreja_id, "escola.editar")) return { ok: false, erro: "Sem permissão nesta igreja." };
  const { error } = await db.from("escolas").update(identidade).eq("id", id);
  if (error) return { ok: false, erro: "Não deu pra salvar. Tente de novo." };
  refresh();
  return { ok: true };
}
