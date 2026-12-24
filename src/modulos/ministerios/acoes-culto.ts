"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { usuarioAtual } from "@/lib/auth";
import { lideraMinisterio } from "@/lib/ministerios/acesso";
import { TOM } from "@/lib/ministerios/cifra";
import { alcanceNoCulto } from "@/lib/ministerios/culto";
import { supabaseAdmin } from "@/lib/supabase/admin";

/*
 * Culto único, respostas com motivo e material das músicas. Tudo devolve
 * Resultado pra tela mostrar o erro no lugar, sem derrubar a página.
 */
export type Resultado = { ok: boolean; erro?: string } | null;

const SEM_LOGIN = { ok: false, erro: "Faça login de novo." };
const SEM = { ok: false, erro: "Sem permissão." };
const FALHOU = { ok: false, erro: "Não deu pra salvar. Tente de novo." };
const campos = (fd: FormData) => Object.fromEntries(fd);
const invalido = (e: z.ZodError) => ({ ok: false, erro: e.issues[0]?.message ?? "Confira os campos." });
const opcional = (max: number) => z.string().trim().max(max).default("").transform((t) => t || null);
const lista = (v: unknown) => (typeof v === "string" ? v.split("\n").map((x) => x.trim()).filter(Boolean) : []);
const https = z.url({ protocol: /^https$/, error: "O link precisa começar com https://" }).max(500);

function pronto(error: unknown): Resultado {
  if (error) return FALHOU;
  refresh();
  return { ok: true };
}

/** Culto que a pessoa pode cuidar. "tudo" = mexe no horário de todos. */
async function cultoEditavel(cultoId: string, precisa: "visual" | "tudo") {
  const u = await usuarioAtual();
  if (!u) return { erro: SEM_LOGIN } as const;
  const a = await alcanceNoCulto(u, cultoId);
  if (!a || a.alcance === "ver" || (precisa === "tudo" && a.alcance !== "tudo")) return { erro: SEM } as const;
  return a;
}

// ------------------------------------------------------------- culto
/** Muda horário, nome, local ou cancela pra todos os ministérios, e avisa quem está escalado. */
export async function remarcarCulto(_: Resultado, fd: FormData): Promise<Resultado> {
  const r = z
    .object({
      cultoId: z.guid(), titulo: z.string().trim().min(2, "Dê um nome ao culto.").max(120), data: z.iso.date("Escolha a data."),
      hora: z.string().regex(/^\d{2}:\d{2}$/, "Escolha a hora."), duracaoMin: z.coerce.number().int().min(15).max(60 * 24 * 7),
      local: opcional(200), cancelado: z.enum(["1", "0"]).default("0"),
    })
    .safeParse(campos(fd));
  if (!r.success) return invalido(r.error);
  const a = await cultoEditavel(r.data.cultoId, "tudo");
  if ("erro" in a) return a.erro!;
  const inicio = new Date(`${r.data.data}T${r.data.hora}:00-03:00`);
  const { error } = await supabaseAdmin().rpc("remarcar_culto", {
    p_culto: r.data.cultoId,
    p_inicio: inicio.toISOString(),
    p_fim: new Date(inicio.getTime() + r.data.duracaoMin * 60_000).toISOString(),
    p_titulo: r.data.titulo,
    p_local: r.data.local,
    p_cancelado: r.data.cancelado === "1",
  });
  return pronto(error);
}

/** Paleta, roupa e referências. Vale pra todas as equipes do culto. */
export async function salvarVisualDoCulto(_: Resultado, fd: FormData): Promise<Resultado> {
  const r = z
    .object({
      cultoId: z.guid(),
      paleta: z.array(z.string().regex(/^#[0-9a-f]{6}$/i, "Cor inválida.")).max(6, "Até 6 cores."),
      roupa: opcional(300),
      referencias: z.preprocess(lista, z.array(https).max(6, "Até 6 referências.")),
    })
    .safeParse({ ...campos(fd), paleta: fd.getAll("cor").filter(Boolean) });
  if (!r.success) return invalido(r.error);
  const { cultoId, ...visual } = r.data;
  const a = await cultoEditavel(cultoId, "visual");
  if ("erro" in a) return a.erro!;
  const { error } = await supabaseAdmin().from("cultos").update(visual).eq("id", cultoId);
  return pronto(error);
}

export async function salvarItemDoCulto(_: Resultado, fd: FormData): Promise<Resultado> {
  const r = z
    .object({
      cultoId: z.guid(), itemId: z.union([z.guid(), z.literal("")]).default(""), titulo: z.string().trim().min(2, "Dê um nome ao momento.").max(120),
      duracaoMin: z.coerce.number({ error: "Diga a duração em minutos." }).int().min(1, "Mínimo de 1 minuto.").max(600), conduz: opcional(120),
    })
    .safeParse(campos(fd));
  if (!r.success) return invalido(r.error);
  const a = await cultoEditavel(r.data.cultoId, "visual");
  if ("erro" in a) return a.erro!;
  const t = supabaseAdmin().from("culto_itens");
  const linha = { titulo: r.data.titulo, duracao_min: r.data.duracaoMin, conduz: r.data.conduz };
  if (r.data.itemId) return pronto((await t.update(linha).eq("id", r.data.itemId).eq("culto_id", r.data.cultoId)).error);
  const { data: ultimo } = await supabaseAdmin().from("culto_itens").select("ordem").eq("culto_id", r.data.cultoId).order("ordem", { ascending: false }).limit(1).maybeSingle();
  return pronto((await t.insert({ ...linha, culto_id: r.data.cultoId, ordem: (ultimo?.ordem ?? 0) + 1 })).error);
}

export async function apagarItemDoCulto(_: Resultado, fd: FormData): Promise<Resultado> {
  const r = z.object({ cultoId: z.guid(), itemId: z.guid() }).safeParse(campos(fd));
  if (!r.success) return invalido(r.error);
  const a = await cultoEditavel(r.data.cultoId, "visual");
  if ("erro" in a) return a.erro!;
  return pronto((await supabaseAdmin().from("culto_itens").delete().eq("id", r.data.itemId).eq("culto_id", r.data.cultoId)).error);
}

/** Recebe todos os itens na ordem nova (campo "item" repetido). */
export async function ordenarCulto(_: Resultado, fd: FormData): Promise<Resultado> {
  const r = z.object({ cultoId: z.guid(), itens: z.array(z.guid()).min(1).max(100) }).safeParse({ cultoId: fd.get("cultoId"), itens: fd.getAll("item") });
  if (!r.success) return invalido(r.error);
  const a = await cultoEditavel(r.data.cultoId, "visual");
  if ("erro" in a) return a.erro!;
  const { data, error } = await supabaseAdmin().rpc("ordenar_culto", { p_culto: r.data.cultoId, p_itens: r.data.itens });
  if (!error && !data) return { ok: false, erro: "Alguém mudou a ordem agora há pouco. Atualize a página." };
  return pronto(error);
}

export async function copiarOrdem(_: Resultado, fd: FormData): Promise<Resultado> {
  const r = z.object({ de: z.guid(), cultoId: z.guid() }).safeParse(campos(fd));
  if (!r.success) return invalido(r.error);
  const a = await cultoEditavel(r.data.cultoId, "visual");
  if ("erro" in a) return a.erro!;
  const { data, error } = await supabaseAdmin().rpc("copiar_ordem_culto", { p_de: r.data.de, p_para: r.data.cultoId });
  if (!error && !data) return { ok: false, erro: "Esse culto já tem uma ordem montada." };
  return pronto(error);
}

/** Nota de um momento pra uma equipe. Cada líder escreve pra sua; quem edita a igreja escreve pra qualquer uma. */
export async function salvarNotaDoCulto(_: Resultado, fd: FormData): Promise<Resultado> {
  const r = z.object({ cultoId: z.guid(), itemId: z.guid(), ministerioId: z.guid(), texto: opcional(500) }).safeParse(campos(fd));
  if (!r.success) return invalido(r.error);
  const a = await cultoEditavel(r.data.cultoId, "visual");
  if ("erro" in a) return a.erro!;
  if (a.alcance !== "tudo" && !a.lidero.includes(r.data.ministerioId)) return SEM;
  const db = supabaseAdmin();
  const [{ data: item }, { data: min }] = await Promise.all([
    db.from("culto_itens").select("id").eq("id", r.data.itemId).eq("culto_id", r.data.cultoId).maybeSingle(),
    db.from("ministerios").select("id").eq("id", r.data.ministerioId).eq("igreja_id", a.culto.igreja_id).maybeSingle(),
  ]);
  if (!item || !min) return SEM;
  const { error } = r.data.texto
    ? await db.from("culto_notas").upsert({ item_id: item.id, ministerio_id: min.id, texto: r.data.texto })
    : await db.from("culto_notas").delete().eq("item_id", item.id).eq("ministerio_id", min.id);
  return pronto(error);
}

// ------------------------------------------------------------- respostas
const Resposta = z
  .object({ id: z.guid(), vai: z.enum(["1", "0"]), motivo: opcional(300) })
  .refine((r) => r.vai === "1" || (r.motivo?.length ?? 0) >= 3, "Conte o motivo pra liderança achar um substituto.");

/** Confirma ou recusa a escala. Recusar exige motivo, que vai no aviso da liderança. */
export async function responderConvocacao(_: Resultado, fd: FormData): Promise<Resultado> {
  const u = await usuarioAtual();
  if (!u) return SEM_LOGIN;
  const r = Resposta.safeParse(campos(fd));
  if (!r.success) return invalido(r.error);
  const db = supabaseAdmin();
  const { data: e } = await db.from("escalas").select("id, compromissos(inicio, escala_status, cancelado)").eq("id", r.data.id).eq("pessoa_id", u.pessoaId).maybeSingle();
  const c = e?.compromissos as unknown as { inicio: string; escala_status: string; cancelado: boolean } | undefined;
  if (!c || c.escala_status !== "publicada" || c.cancelado || new Date(c.inicio) < new Date()) return { ok: false, erro: "Essa escala não aceita mais resposta." };
  const vai = r.data.vai === "1";
  const { error } = await db
    .from("escalas")
    .update({ status: vai ? "confirmado" : "recusado", respondida_em: new Date().toISOString(), motivo_recusa: vai ? null : r.data.motivo })
    .eq("id", r.data.id);
  return pronto(error);
}

/** Vai ou não no ensaio. Não muda a confirmação do culto. */
export async function responderEnsaio(_: Resultado, fd: FormData): Promise<Resultado> {
  const u = await usuarioAtual();
  if (!u) return SEM_LOGIN;
  const r = Resposta.safeParse(campos(fd));
  if (!r.success) return invalido(r.error);
  const db = supabaseAdmin();
  const [{ data: c }, { data: esperados }] = await Promise.all([
    db.from("compromissos").select("inicio, cancelado").eq("id", r.data.id).eq("tipo", "ensaio").maybeSingle(),
    db.rpc("esperados_ensaio", { p_compromisso: r.data.id }),
  ]);
  if (!c || c.cancelado || new Date(c.inicio) < new Date()) return { ok: false, erro: "Esse ensaio não aceita mais resposta." };
  if (!(esperados as string[] | null)?.includes(u.pessoaId)) return { ok: false, erro: "Você não está escalado nesse ensaio." };
  const vai = r.data.vai === "1";
  const { error } = await db
    .from("ensaio_respostas")
    .upsert({ compromisso_id: r.data.id, pessoa_id: u.pessoaId, vai, motivo: vai ? null : r.data.motivo, respondida_em: new Date().toISOString() });
  return pronto(error);
}

// ------------------------------------------------------------- músicas
async function musicaEditavel(musicaId: string) {
  const u = await usuarioAtual();
  if (!u) return SEM_LOGIN;
  const { data: m } = await supabaseAdmin().from("musicas").select("ministerio_id").eq("id", musicaId).maybeSingle();
  return m && (await lideraMinisterio(u.pessoaId, m.ministerio_id)) ? null : SEM;
}

/** Tudo da música: tom, BPM, compasso, links, cifra, letra e mapa (uma parte por linha). */
export async function editarMusica(_: Resultado, fd: FormData): Promise<Resultado> {
  const vazioNulo = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
  const longo = z.string().max(20000).default("").transform((t) => (t.trim() ? t.replace(/\r\n/g, "\n").trimEnd() : null));
  const r = z
    .object({
      musicaId: z.guid(), titulo: z.string().trim().min(1, "Dê um título.").max(150), artista: opcional(120),
      tom_original: z.preprocess(vazioNulo, z.string().regex(TOM, "Tom inválido (ex.: G, F#, Bbm).").nullable()),
      bpm: z.preprocess(vazioNulo, z.coerce.number().int().min(30).max(260).nullable()),
      compasso: z.preprocess(vazioNulo, z.string().regex(/^[1-9]\d?\/(2|4|8|16)$/, "Compasso inválido (ex.: 4/4, 6/8).").nullable()),
      link_cifra: z.preprocess(vazioNulo, https.nullable()), link_video: z.preprocess(vazioNulo, https.nullable()),
      cifra: longo, letra: longo, mapa: z.preprocess(lista, z.array(z.string().max(60)).max(40)),
    })
    .refine((m) => !m.cifra || m.tom_original, "Diga o tom da cifra. Sem ele não dá pra mudar de tom.")
    .safeParse(campos(fd));
  if (!r.success) return invalido(r.error);
  const { musicaId, ...musica } = r.data;
  const erro = await musicaEditavel(musicaId);
  if (erro) return erro;
  return pronto((await supabaseAdmin().from("musicas").update(musica).eq("id", musicaId)).error);
}

export async function adicionarAnexo(_: Resultado, fd: FormData): Promise<Resultado> {
  const r = z.object({ musicaId: z.guid(), tipo: z.enum(["audio", "arquivo"]), nome: z.string().trim().min(2, "Dê um nome.").max(80), url: https }).safeParse(campos(fd));
  if (!r.success) return invalido(r.error);
  const erro = await musicaEditavel(r.data.musicaId);
  if (erro) return erro;
  const db = supabaseAdmin();
  const { count } = await db.from("musica_anexos").select("id", { count: "exact", head: true }).eq("musica_id", r.data.musicaId);
  const { musicaId, ...anexo } = r.data;
  return pronto((await db.from("musica_anexos").insert({ ...anexo, musica_id: musicaId, ordem: (count ?? 0) + 1 })).error);
}

export async function apagarAnexo(_: Resultado, fd: FormData): Promise<Resultado> {
  const r = z.object({ musicaId: z.guid(), anexoId: z.guid() }).safeParse(campos(fd));
  if (!r.success) return invalido(r.error);
  const erro = await musicaEditavel(r.data.musicaId);
  if (erro) return erro;
  return pronto((await supabaseAdmin().from("musica_anexos").delete().eq("id", r.data.anexoId).eq("musica_id", r.data.musicaId)).error);
}
