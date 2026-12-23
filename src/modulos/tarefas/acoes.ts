"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { usuarioAtual } from "@/lib/auth";
import { editorDoEvento } from "@/lib/evento-painel";
import { lideraMinisterio } from "@/lib/ministerios/acesso";
import { pessoaDaBusca } from "@/lib/pessoas";
import { supabaseAdmin } from "@/lib/supabase/admin";

export type ResultadoTarefa = { ok: boolean; erro?: string } | null;
const SEM = { ok: false, erro: "Sem permissão." };

/** Igreja onde a pessoa pode mexer nas tarefas deste evento ou ministério. */
async function dono(alvo: { evento_id?: string | null; ministerio_id?: string | null }) {
  const u = await usuarioAtual();
  if (!u) return null;
  if (alvo.evento_id) {
    const e = await editorDoEvento(alvo.evento_id);
    return e && { pessoaId: u.pessoaId, igreja: e.evento.igreja_id as string };
  }
  if (!alvo.ministerio_id || !(await lideraMinisterio(u.pessoaId, alvo.ministerio_id))) return null;
  const { data } = await supabaseAdmin().from("ministerios").select("igreja_id").eq("id", alvo.ministerio_id).single();
  return data && { pessoaId: u.pessoaId, igreja: data.igreja_id as string };
}

const vazio = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);

export async function criarTarefa(_: ResultadoTarefa, fd: FormData): Promise<ResultadoTarefa> {
  const r = z.object({
    evento_id: z.guid().nullable(),
    ministerio_id: z.guid().nullable(),
    titulo: z.string().trim().min(2, "Escreva a tarefa").max(200),
    prazo: z.iso.date().nullable(),
    responsavel: z.string().max(160).nullable(),
  }).safeParse({ evento_id: vazio(fd.get("evento_id")), ministerio_id: vazio(fd.get("ministerio_id")), titulo: fd.get("titulo"), prazo: vazio(fd.get("prazo")), responsavel: vazio(fd.get("responsavel")) });
  if (!r.success) return { ok: false, erro: r.error.issues[0]?.message };
  const { responsavel, ...dados } = r.data;
  if (!!dados.evento_id === !!dados.ministerio_id) return SEM;
  const d = await dono(dados);
  if (!d) return SEM;
  let responsavel_id: string | null = null;
  if (responsavel) {
    const p = await pessoaDaBusca(responsavel, [d.igreja]);
    if ("erro" in p) return { ok: false, erro: p.erro };
    responsavel_id = p.id;
  }
  const { error } = await supabaseAdmin().from("tarefas").insert({ ...dados, responsavel_id });
  if (error) return { ok: false, erro: "Não deu pra salvar." };
  refresh();
  return { ok: true };
}

async function tarefa(id: string) {
  const { data } = await supabaseAdmin().from("tarefas").select("id, evento_id, ministerio_id, responsavel_id").eq("id", z.guid().parse(id)).maybeSingle();
  return data;
}

/** Quem cuida do evento/ministério marca qualquer uma; o responsável marca a dele. */
export async function marcarTarefa(id: string, feita: boolean) {
  const t = await tarefa(id);
  const u = await usuarioAtual();
  if (!t || !u || (t.responsavel_id !== u.pessoaId && !(await dono(t)))) return SEM;
  await supabaseAdmin().from("tarefas").update({ feita_em: feita ? new Date().toISOString() : null, feita_por: feita ? u.pessoaId : null }).eq("id", t.id);
  refresh();
  return { ok: true };
}

export async function apagarTarefa(fd: FormData) {
  const t = await tarefa(String(fd.get("id")));
  if (!t || !(await dono(t))) return;
  await supabaseAdmin().from("tarefas").delete().eq("id", t.id);
  refresh();
}
