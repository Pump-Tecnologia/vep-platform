"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { usuarioAtual } from "@/lib/auth";
import { instante } from "@/lib/datas";
import { editorDoEvento } from "@/lib/evento-painel";
import { slugify } from "@/lib/format";
import { pessoaDaBusca } from "@/lib/pessoas";
import { pode } from "@/lib/permissoes";
import { supabaseAdmin } from "@/lib/supabase/admin";

export type Resultado = { ok: boolean; erro?: string } | null;
const SEM = { ok: false, erro: "Sem permissão." };
const FALHOU = { ok: false, erro: "Não deu pra salvar." };

const opcional = (max: number) => z.preprocess((v) => (typeof v === "string" && v.trim() ? v.trim() : null), z.string().max(max).nullable());
const hora = z.string().regex(/^\d{2}:\d{2}$/, "Hora inválida");
const invalido = (e: z.ZodError): Resultado => ({ ok: false, erro: e.issues[0]?.message });

// ---------------------------------------------------------------- programação
const itemSchema = z.object({
  id: opcional(40),
  evento_id: z.guid(),
  dia: z.iso.date("Escolha o dia"),
  hora,
  ate: z.preprocess((v) => v || null, hora.nullable()),
  titulo: z.string().trim().min(2, "Dê um nome").max(120),
  descricao: opcional(500),
  local: opcional(120),
  conduz: opcional(120),
  tipo: z.enum(["programacao", "refeicao", "transporte"]),
  so_equipe: z.preprocess((v) => v === "1", z.boolean()),
});

export async function salvarProgramacao(_: Resultado, fd: FormData): Promise<Resultado> {
  const r = itemSchema.safeParse(Object.fromEntries(fd));
  if (!r.success) return invalido(r.error);
  const { id, dia, hora: h, ate, ...d } = r.data;
  const e = await editorDoEvento(d.evento_id);
  if (!e) return SEM;
  if (!e.evento.inicio) return { ok: false, erro: "Defina a data do evento antes do cronograma." };
  const inicio = instante(dia, h);
  // Terminou "antes" de começar = passou da meia-noite
  const fim = ate && new Date(Date.parse(instante(dia, ate)) + (ate <= h ? 864e5 : 0)).toISOString();
  const linha = { ...d, inicio, fim };
  const t = supabaseAdmin().from("evento_programacao");
  const { error } = id ? await t.update(linha).eq("id", id).eq("evento_id", d.evento_id) : await t.insert(linha);
  if (error) return FALHOU;
  refresh();
  return { ok: true };
}

// ---------------------------------------------------------------- informações e arquivos
const infoSchema = z.object({
  id: opcional(40),
  evento_id: z.guid(),
  tipo: z.enum(["util", "levar", "regra", "contato", "arquivo"]),
  titulo: z.string().trim().min(2, "Dê um nome").max(120),
  texto: opcional(2000),
  telefone: z.preprocess((v) => String(v ?? "").replace(/\D/g, "") || null, z.string().regex(/^\d{10,13}$/, "Telefone com DDD").nullable()),
  url: z.preprocess((v) => (typeof v === "string" && v.trim() ? v.trim() : null), z.url({ protocol: /^https$/, error: "O link precisa começar com https://" }).max(1000).nullable()),
  so_equipe: z.preprocess((v) => v === "1", z.boolean()),
});

export async function salvarInformacao(_: Resultado, fd: FormData): Promise<Resultado> {
  const r = infoSchema.safeParse(Object.fromEntries(fd));
  if (!r.success) return invalido(r.error);
  const { id, ...d } = r.data;
  if (d.tipo === "arquivo" && !d.url) return { ok: false, erro: "Cole o link do arquivo." };
  if (d.tipo === "contato" && !d.telefone) return { ok: false, erro: "Falta o telefone." };
  if (!(await editorDoEvento(d.evento_id))) return SEM;
  const db = supabaseAdmin();
  if (id) {
    const { error } = await db.from("evento_informacoes").update(d).eq("id", id).eq("evento_id", d.evento_id);
    if (error) return FALHOU;
  } else {
    const { count } = await db.from("evento_informacoes").select("id", { count: "exact", head: true }).eq("evento_id", d.evento_id);
    const { error } = await db.from("evento_informacoes").insert({ ...d, ordem: count ?? 0 });
    if (error) return FALHOU;
  }
  refresh();
  return { ok: true };
}

/** Apaga um item da programação ou das informações. */
export async function apagarItem(fd: FormData) {
  const r = z.object({ tabela: z.enum(["evento_programacao", "evento_informacoes"]), id: z.guid(), evento_id: z.guid() }).parse(Object.fromEntries(fd));
  if (!(await editorDoEvento(r.evento_id))) return;
  await supabaseAdmin().from(r.tabela).delete().eq("id", r.id).eq("evento_id", r.evento_id);
  refresh();
}

// ---------------------------------------------------------------- equipe
export async function salvarEquipe(_: Resultado, fd: FormData): Promise<Resultado> {
  const r = z.object({ evento_id: z.guid(), pessoa: z.string().trim().min(3, "Quem é?").max(160), papel: z.string().trim().min(2, "O que faz?").max(60) }).safeParse(Object.fromEntries(fd));
  if (!r.success) return invalido(r.error);
  const e = await editorDoEvento(r.data.evento_id);
  if (!e) return SEM;
  const p = await pessoaDaBusca(r.data.pessoa, [e.evento.igreja_id]);
  if ("erro" in p) return { ok: false, erro: p.erro };
  const { error } = await supabaseAdmin().from("evento_equipe").upsert({ evento_id: r.data.evento_id, pessoa_id: p.id, papel: r.data.papel });
  if (error) return FALHOU;
  refresh();
  return { ok: true };
}

export async function tirarDaEquipe(fd: FormData) {
  const r = z.object({ evento_id: z.guid(), pessoa_id: z.guid() }).parse(Object.fromEntries(fd));
  if (!(await editorDoEvento(r.evento_id))) return;
  await supabaseAdmin().from("evento_equipe").delete().eq("evento_id", r.evento_id).eq("pessoa_id", r.pessoa_id);
  refresh();
}

// ---------------------------------------------------------------- pagamento parado
/** Põe um lembrete na fila do WhatsApp (o n8n envia). No máximo um por dia por pedido. */
export async function lembrarPagamento(_: Resultado, fd: FormData): Promise<Resultado> {
  const id = z.guid().parse(fd.get("pedido_id"));
  const db = supabaseAdmin();
  const [u, { data: p }] = await Promise.all([
    usuarioAtual(),
    db.from("pedidos").select("id, igreja_id, status, comprador_id, comprador:pessoas!pedidos_comprador_id_fkey(telefone)").eq("id", id).maybeSingle(),
  ]);
  if (!u || !p || !pode(u.permissoes, p.igreja_id, ["eventos.editar", "financeiro.baixar"])) return SEM;
  if (p.status !== "pendente") return { ok: false, erro: "Esse pedido não está mais pendente." };
  const telefone = (p.comprador as unknown as { telefone: string | null }).telefone;
  if (!telefone || !/^\d{10,13}$/.test(telefone)) return { ok: false, erro: "Sem telefone no cadastro." };
  const { data: ultimo } = await db.from("fila_whatsapp").select("created_at").eq("pedido_id", id).eq("modelo", "pagamento_lembrete_manual").maybeSingle();
  if (ultimo && Date.now() - Date.parse(ultimo.created_at) < 864e5) return { ok: false, erro: "Já foi lembrado hoje." };
  const agora = new Date().toISOString();
  const { data: quando } = await db.rpc("ajustar_janela", { p_quando: agora, p_inicio: "08:00", p_fim: "21:00" });
  const { error } = await db.from("fila_whatsapp").upsert(
    { igreja_id: p.igreja_id, pedido_id: id, pessoa_id: p.comprador_id, telefone, modelo: "pagamento_lembrete_manual", agendado_para: quando ?? agora, status: "pendente", tentativas: 0, enviado_em: null, reservado_em: null, erro: null, created_at: agora },
    { onConflict: "pedido_id,modelo" },
  );
  if (error) return FALHOU;
  refresh();
  return { ok: true };
}

// ---------------------------------------------------------------- repetir
/** Cria a próxima edição a partir de um evento que já existe e abre a edição dela. */
export async function repetirEvento(_: Resultado, fd: FormData): Promise<Resultado> {
  const r = z.object({ evento_id: z.guid(), nome: z.string().trim().min(3, "Dê um nome").max(120), dia: z.iso.date("Escolha a data") }).safeParse(Object.fromEntries(fd));
  if (!r.success) return invalido(r.error);
  const e = await editorDoEvento(r.data.evento_id);
  if (!e) return SEM;
  if (!e.evento.inicio) return { ok: false, erro: "Esse evento não tem data pra repetir." };
  const db = supabaseAdmin();
  const base = slugify(r.data.nome) || "evento";
  const { data: usados } = await db.from("eventos").select("slug").like("slug", `${base}%`);
  let slug = base;
  for (let n = 2; usados?.some((x) => x.slug === slug); n++) slug = `${base}-${n}`;
  const horaInicio = new Date(e.evento.inicio).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });
  const { data: novo, error } = await db.rpc("repetir_evento", { p_evento: r.data.evento_id, p_nome: r.data.nome, p_slug: slug, p_inicio: instante(r.data.dia, horaInicio) });
  if (error) return FALHOU;
  redirect(`/painel/eventos/${novo}/editar`);
}
