"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { usuarioAtual } from "@/lib/auth";
import { hojeBR } from "@/lib/datas";
import { slugify } from "@/lib/format";
import { pode } from "@/lib/permissoes";
import { pessoaDaBusca } from "@/lib/pessoas";
import { lideraMinisterio, participaMinisterio } from "@/lib/ministerios/acesso";

const id = z.guid();
const texto = (max: number) =>
  z.preprocess((v) => (typeof v === "string" && v.trim() ? v.trim() : null), z.string().max(max).nullable());
const TOM = /^[A-G](#|b)?m?$/;

async function pessoaId() {
  const u = await usuarioAtual();
  if (!u) redirect("/login");
  return u.pessoaId;
}

function falha(msg: string): never {
  throw new Error(msg);
}

async function compromisso(cid: string) {
  const { data } = await supabaseAdmin()
    .from("compromissos")
    .select("id, ministerio_id, inicio, escala_status, repertorio_status, cancelado, tipo")
    .eq("id", cid)
    .maybeSingle();
  return data ?? falha("Compromisso não encontrado.");
}

async function exigirLider(ministerioId: string) {
  const p = await pessoaId();
  if (!(await lideraMinisterio(p, ministerioId))) falha("Só a liderança do ministério pode fazer isso.");
  return p;
}

const dataHora = (data: string, hora: string) => new Date(`${data}T${hora}:00-03:00`);

// ---------------------------------------------------------------------
// Escalado
// ---------------------------------------------------------------------

export async function responderEscala(fd: FormData) {
  const p = await pessoaId();
  const escalaId = id.parse(fd.get("escalaId"));
  const aceita = fd.get("resposta") === "confirmar";
  const motivo = texto(300).parse(fd.get("motivo"));
  const db = supabaseAdmin();
  const { data: e } = await db.from("escalas").select("id, pessoa_id, compromisso_id").eq("id", escalaId).maybeSingle();
  if (!e || e.pessoa_id !== p) falha("Escala não encontrada.");
  const c = await compromisso(e.compromisso_id);
  if (c.escala_status !== "publicada" || c.cancelado || new Date(c.inicio) < new Date()) falha("Essa escala não aceita mais resposta.");
  await db
    .from("escalas")
    .update({ status: aceita ? "confirmado" : "recusado", respondida_em: new Date().toISOString(), motivo_recusa: aceita ? null : motivo })
    .eq("id", escalaId);
  refresh();
}

export async function pedirTroca(fd: FormData) {
  const p = await pessoaId();
  const escalaId = id.parse(fd.get("escalaId"));
  const substitutoId = id.parse(fd.get("substitutoId"));
  const motivo = texto(300).parse(fd.get("motivo"));
  const db = supabaseAdmin();
  const { data: e } = await db.from("escalas").select("id, pessoa_id, funcao_id, compromisso_id").eq("id", escalaId).maybeSingle();
  if (!e || e.pessoa_id !== p) falha("Escala não encontrada.");
  const cc = await compromisso(e.compromisso_id);
  const { data: flag } = await db.from("ministerios").select("permite_troca").eq("id", cc.ministerio_id).single();
  if (!flag?.permite_troca) falha("Troca entre membros está desligada neste ministério. Fala com a liderança.");
  // Substituto precisa saber a mesma função e não estar no mesmo compromisso
  const { data: apto } = await db.from("membro_funcoes").select("pessoa_id").eq("funcao_id", e.funcao_id).eq("pessoa_id", substitutoId).maybeSingle();
  if (!apto) falha("Essa pessoa não faz essa função.");
  const { data: ja } = await db.from("escalas").select("id").eq("compromisso_id", e.compromisso_id).eq("pessoa_id", substitutoId).maybeSingle();
  if (ja) falha("Essa pessoa já está escalada nesse dia.");
  const { error } = await db.from("trocas").insert({ escala_id: escalaId, solicitante_id: p, substituto_id: substitutoId, motivo });
  if (error) falha(error.code === "23505" ? "Já existe uma troca aberta pra essa escala." : error.message);
  refresh();
}

/** Substituto aceita ou recusa assumir. */
export async function responderTroca(fd: FormData) {
  const p = await pessoaId();
  const trocaId = id.parse(fd.get("trocaId"));
  const aceita = fd.get("resposta") === "aceitar";
  await supabaseAdmin()
    .from("trocas")
    .update({ status: aceita ? "aguardando_lider" : "recusada" })
    .eq("id", trocaId)
    .eq("substituto_id", p)
    .eq("status", "aguardando_substituto");
  refresh();
}

export async function cancelarTroca(fd: FormData) {
  const p = await pessoaId();
  await supabaseAdmin()
    .from("trocas")
    .update({ status: "cancelada" })
    .eq("id", id.parse(fd.get("trocaId")))
    .eq("solicitante_id", p)
    .in("status", ["aguardando_substituto", "aguardando_lider"]);
  refresh();
}

const Indisp = z.object({
  de: z.iso.date(),
  ate: z.iso.date(),
  motivo: texto(200),
  ministerioId: z.preprocess((v) => (v ? v : null), z.guid().nullable()),
});

export async function adicionarIndisponibilidade(fd: FormData) {
  const p = await pessoaId();
  const d = Indisp.parse(Object.fromEntries(fd));
  if (d.ate < d.de) falha("A data final é antes da inicial.");
  await supabaseAdmin().from("indisponibilidades").insert({ pessoa_id: p, ministerio_id: d.ministerioId, de: d.de, ate: d.ate, motivo: d.motivo });
  refresh();
}

export async function removerIndisponibilidade(fd: FormData) {
  const p = await pessoaId();
  await supabaseAdmin().from("indisponibilidades").delete().eq("id", id.parse(fd.get("id"))).eq("pessoa_id", p);
  refresh();
}

export async function definirMeuTom(fd: FormData) {
  const p = await pessoaId();
  const musicaId = id.parse(fd.get("musicaId"));
  const tom = String(fd.get("tom") ?? "").trim();
  const db = supabaseAdmin();
  const { data: m } = await db.from("musicas").select("ministerio_id").eq("id", musicaId).maybeSingle();
  if (!m || !(await participaMinisterio(p, m.ministerio_id))) falha("Música não encontrada.");
  if (!tom) await db.from("musica_tons").delete().eq("musica_id", musicaId).eq("pessoa_id", p);
  else if (!TOM.test(tom)) falha("Tom inválido (ex.: G, F#, Bbm).");
  else await db.from("musica_tons").upsert({ musica_id: musicaId, pessoa_id: p, tom });
  refresh();
}

// ---------------------------------------------------------------------
// Liderança: agenda e escala
// ---------------------------------------------------------------------

export async function gerarAgenda(fd: FormData) {
  await exigirLider(id.parse(fd.get("ministerioId")));
  await supabaseAdmin().rpc("gerar_compromissos", { p_dias: 60 });
  refresh();
}

const NovoCompromisso = z.object({
  ministerioId: z.guid(),
  tipo: z.enum(["culto", "ensaio", "evento", "outro"]),
  titulo: z.string().trim().min(2).max(120),
  data: z.iso.date(),
  hora: z.string().regex(/^\d{2}:\d{2}$/),
  duracaoMin: z.coerce.number().int().min(15).max(60 * 24 * 7),
  local: texto(200),
  eventoId: z.preprocess((v) => (v ? v : null), z.guid().nullable()),
});

/** Ensaio avulso vale para o próximo culto/evento do ministério. */
async function proximoCulto(ministerioId: string, depois: Date) {
  const { data } = await supabaseAdmin()
    .from("compromissos")
    .select("id")
    .eq("ministerio_id", ministerioId)
    .in("tipo", ["culto", "evento"])
    .eq("cancelado", false)
    .gt("inicio", depois.toISOString())
    .order("inicio")
    .limit(1)
    .maybeSingle();
  return data?.id ?? null;
}

export async function criarCompromisso(fd: FormData) {
  const d = NovoCompromisso.parse(Object.fromEntries(fd));
  await exigirLider(d.ministerioId);
  const inicio = dataHora(d.data, d.hora);
  const { data, error } = await supabaseAdmin()
    .from("compromissos")
    .insert({
      ministerio_id: d.ministerioId,
      tipo: d.tipo,
      titulo: d.titulo,
      inicio: inicio.toISOString(),
      fim: new Date(inicio.getTime() + d.duracaoMin * 60_000).toISOString(),
      local: d.local,
      evento_id: d.eventoId,
      ensaio_para_id: d.tipo === "ensaio" ? await proximoCulto(d.ministerioId, inicio) : null,
    })
    .select("id")
    .single();
  if (error) falha(error.message);
  redirect(`/painel/ministerios/${d.ministerioId}/compromissos/${data.id}`);
}

export async function cancelarCompromisso(fd: FormData) {
  const c = await compromisso(id.parse(fd.get("compromissoId")));
  await exigirLider(c.ministerio_id);
  await supabaseAdmin().from("compromissos").update({ cancelado: true }).eq("id", c.id);
  refresh();
}

export async function sugerirEscala(fd: FormData) {
  const c = await compromisso(id.parse(fd.get("compromissoId")));
  await exigirLider(c.ministerio_id);
  await supabaseAdmin().rpc("sugerir_escala", { p_compromisso: c.id });
  refresh();
}

/**
 * Monta a escala de um período: semana (7 dias a partir da data) ou mês inteiro.
 * Gera a agenda fixa, preenche as vagas por rodízio e, se pedido, já publica.
 */
export async function montarPeriodo(fd: FormData) {
  const ministerioId = id.parse(fd.get("ministerioId"));
  const periodo = z.enum(["semana", "mes"]).parse(fd.get("periodo"));
  const publicar = fd.get("publicar") === "1";
  await exigirLider(ministerioId);
  let ini: Date, fim: Date;
  if (periodo === "mes") {
    const mes = z.string().regex(/^\d{4}-\d{2}$/).parse(fd.get("mes"));
    const [a, m] = mes.split("-").map(Number);
    ini = dataHora(mes + "-01", "00:00");
    fim = dataHora(`${m === 12 ? a + 1 : a}-${String(m === 12 ? 1 : m + 1).padStart(2, "0")}-01`, "00:00");
  } else {
    ini = dataHora(z.iso.date().parse(fd.get("inicio")), "00:00");
    fim = new Date(ini.getTime() + 7 * 86_400_000);
  }
  const db = supabaseAdmin();
  await db.rpc("gerar_compromissos", { p_dias: 75 });
  const { data: lista } = await db
    .from("compromissos")
    .select("id, tipo")
    .eq("ministerio_id", ministerioId)
    .eq("escala_status", "rascunho")
    .eq("cancelado", false)
    .gte("inicio", ini.toISOString())
    .lt("inicio", fim.toISOString())
    .order("inicio");
  for (const c of lista ?? []) {
    if (c.tipo !== "ensaio") await db.rpc("sugerir_escala", { p_compromisso: c.id });
    if (publicar) await db.from("compromissos").update({ escala_status: "publicada", escala_publicada_em: new Date().toISOString() }).eq("id", c.id);
  }
  refresh();
}

export async function escalar(fd: FormData) {
  const c = await compromisso(id.parse(fd.get("compromissoId")));
  await exigirLider(c.ministerio_id);
  const funcaoId = id.parse(fd.get("funcaoId"));
  const pessoa = id.parse(fd.get("pessoaId"));
  const { error } = await supabaseAdmin().from("escalas").insert({ compromisso_id: c.id, funcao_id: funcaoId, pessoa_id: pessoa });
  if (error) falha(error.code === "23505" ? "Essa pessoa já está escalada nesse dia." : error.message);
  refresh();
}

export async function removerEscala(fd: FormData) {
  const escalaId = id.parse(fd.get("escalaId"));
  const db = supabaseAdmin();
  const { data: e } = await db.from("escalas").select("compromisso_id").eq("id", escalaId).maybeSingle();
  if (!e) return;
  const c = await compromisso(e.compromisso_id);
  await exigirLider(c.ministerio_id);
  await db.from("escalas").delete().eq("id", escalaId);
  refresh();
}

export async function publicarEscala(fd: FormData) {
  const c = await compromisso(id.parse(fd.get("compromissoId")));
  await exigirLider(c.ministerio_id);
  await supabaseAdmin()
    .from("compromissos")
    .update({ escala_status: "publicada", escala_publicada_em: new Date().toISOString() })
    .eq("id", c.id);
  refresh();
}

export async function decidirTroca(fd: FormData) {
  const trocaId = id.parse(fd.get("trocaId"));
  const aprovar = fd.get("decisao") === "aprovar";
  const db = supabaseAdmin();
  const { data: t } = await db.from("trocas").select("id, escalas(compromisso_id)").eq("id", trocaId).maybeSingle();
  if (!t) falha("Troca não encontrada.");
  const c = await compromisso((t.escalas as unknown as { compromisso_id: string }).compromisso_id);
  const lider = await exigirLider(c.ministerio_id);
  if (aprovar) {
    const { error } = await db.rpc("aplicar_troca", { p_troca: trocaId, p_lider: lider });
    if (error) falha(error.message);
  } else {
    await db.from("trocas").update({ status: "recusada", decidida_por: lider }).eq("id", trocaId).eq("status", "aguardando_lider");
  }
  refresh();
}

export async function registrarPresenca(fd: FormData) {
  const c = await compromisso(id.parse(fd.get("compromissoId")));
  const lider = await exigirLider(c.ministerio_id);
  const esperados = z.array(z.guid()).max(300).parse(fd.getAll("esperado"));
  const presentes = new Set(fd.getAll("presente").map(String));
  if (!esperados.length) return;
  await supabaseAdmin()
    .from("presencas_compromisso")
    .upsert(
      esperados.map((p) => ({ compromisso_id: c.id, pessoa_id: p, presente: presentes.has(p), registrada_por: lider, registrada_em: new Date().toISOString() })),
    );
  refresh();
}

// ---------------------------------------------------------------------
// Liderança: membros, funções e agenda fixa
// ---------------------------------------------------------------------

const NovoMembro = z.object({
  ministerioId: z.guid(),
  nome: z.string().trim().min(2).max(120),
  telefone: z.string().transform((s) => s.replace(/\D/g, "")).pipe(z.string().regex(/^\d{10,13}$/, "Telefone com DDD")),
});

export async function adicionarMembro(fd: FormData) {
  const d = NovoMembro.parse(Object.fromEntries(fd));
  await exigirLider(d.ministerioId);
  const db = supabaseAdmin();
  const { data: min } = await db.from("ministerios").select("igreja_id").eq("id", d.ministerioId).single();
  let { data: pessoa } = await db.from("pessoas").select("id").eq("telefone", d.telefone).limit(1).maybeSingle();
  if (!pessoa) {
    const { data: nova, error } = await db.from("pessoas").insert({ nome: d.nome, telefone: d.telefone }).select("id").single();
    if (error) falha(error.message);
    pessoa = nova;
  }
  await db.from("vinculos").upsert({ pessoa_id: pessoa.id, igreja_id: min!.igreja_id }, { ignoreDuplicates: true });
  await db
    .from("ministerio_membros")
    .upsert({ ministerio_id: d.ministerioId, pessoa_id: pessoa.id, status: "ativo" }, { ignoreDuplicates: true });
  refresh();
}

const AtualizaMembro = z.object({
  ministerioId: z.guid(),
  pessoaId: z.guid(),
  funcao: z.enum(["lider", "auxiliar", "membro"]),
  status: z.enum(["em_teste", "ativo", "afastado", "saiu"]),
});

async function gravarMembro(fd: FormData) {
  const d = AtualizaMembro.parse(Object.fromEntries(fd));
  await exigirLider(d.ministerioId);
  const funcoes = z.array(z.guid()).max(30).parse(fd.getAll("funcoes"));
  const db = supabaseAdmin();
  // Só mexe nas anotações quando a tela tem o campo
  const observacoes = fd.has("observacoes") ? { observacoes: texto(1000).parse(fd.get("observacoes")) } : {};
  await db.from("ministerio_membros").update({ funcao: d.funcao, status: d.status, ...observacoes }).eq("ministerio_id", d.ministerioId).eq("pessoa_id", d.pessoaId);
  await db.from("membro_funcoes").delete().eq("ministerio_id", d.ministerioId).eq("pessoa_id", d.pessoaId);
  if (funcoes.length) {
    const { data: validas } = await db.from("ministerio_funcoes").select("id").eq("ministerio_id", d.ministerioId).in("id", funcoes);
    await db
      .from("membro_funcoes")
      .insert((validas ?? []).map((f) => ({ ministerio_id: d.ministerioId, pessoa_id: d.pessoaId, funcao_id: f.id })));
  }
  refresh();
}

export async function atualizarMembro(fd: FormData) {
  await gravarMembro(fd);
}

type Resultado = { ok: boolean; erro?: string } | null;

/** O mesmo do atualizarMembro, devolvendo o resultado pra tela. */
export async function salvarIntegrante(_: Resultado, fd: FormData): Promise<Resultado> {
  try {
    await gravarMembro(fd);
    return { ok: true };
  } catch (e) {
    return { ok: false, erro: e instanceof z.ZodError ? e.issues[0]?.message : e instanceof Error ? e.message : "Não deu pra salvar." };
  }
}

/** Põe alguém no ministério pelo cadastro (nome ou telefone). Nome e telefone novos: cadastra a pessoa. */
export async function porNoMinisterio(_: Resultado, fd: FormData): Promise<Resultado> {
  const r = z.object({ ministerioId: z.guid(), nome: z.string().trim().min(3, "Digite o nome").max(120), funcao: z.enum(["lider", "auxiliar", "membro"]) }).safeParse(Object.fromEntries(fd));
  if (!r.success) return { ok: false, erro: r.error.issues[0]?.message };
  const { ministerioId, nome, funcao } = r.data;
  if (!(await lideraMinisterio(await pessoaId(), ministerioId))) return { ok: false, erro: "Sem permissão." };
  const db = supabaseAdmin();
  const { data: min } = await db.from("ministerios").select("igreja_id").eq("id", ministerioId).single();
  const telefone = String(fd.get("telefone") ?? "").replace(/\D/g, "");
  if (telefone && !/^\d{10,13}$/.test(telefone)) return { ok: false, erro: "Telefone com DDD." };
  const achada = await pessoaDaBusca(telefone || nome, [min!.igreja_id]);
  let quem: string;
  if (!("erro" in achada)) quem = achada.id;
  else if (!telefone) return { ok: false, erro: `${achada.erro.replace(" Cadastre em Pessoas primeiro.", "")} Com o WhatsApp eu cadastro agora.` };
  else {
    const { data: nova, error } = await db.from("pessoas").insert({ nome, telefone }).select("id").single();
    if (error) return { ok: false, erro: "Não deu pra cadastrar." };
    quem = nova.id;
    await db.from("vinculos").insert({ pessoa_id: quem, igreja_id: min!.igreja_id });
  }
  const { data: ja } = await db.from("ministerio_membros").select("status").eq("ministerio_id", ministerioId).eq("pessoa_id", quem).maybeSingle();
  if (ja && ja.status !== "saiu") return { ok: false, erro: "Essa pessoa já está no ministério." };
  const { error } = await db.from("ministerio_membros").upsert({ ministerio_id: ministerioId, pessoa_id: quem, funcao, status: "ativo", desde: hojeBR() });
  if (error) return { ok: false, erro: "Não deu pra salvar." };
  refresh();
  return { ok: true };
}

export async function criarMinisterio(_: Resultado, fd: FormData): Promise<Resultado> {
  const r = z.object({ igreja: z.guid(), nome: z.string().trim().min(3, "Dê um nome").max(60) }).safeParse(Object.fromEntries(fd));
  if (!r.success) return { ok: false, erro: r.error.issues[0]?.message };
  const u = await usuarioAtual();
  if (!u || !pode(u.permissoes, r.data.igreja, "ministerios.editar")) return { ok: false, erro: "Sem permissão." };
  const lider = String(fd.get("lider") ?? "").trim();
  const achado = lider ? await pessoaDaBusca(lider, [r.data.igreja]) : null;
  if (achado && "erro" in achado) return { ok: false, erro: achado.erro };
  const db = supabaseAdmin();
  const { data, error } = await db.from("ministerios").insert({ igreja_id: r.data.igreja, nome: r.data.nome, slug: slugify(r.data.nome), usa_repertorio: fd.get("repertorio") === "1" }).select("id").single();
  if (error) return { ok: false, erro: error.code === "23505" ? "Já existe um ministério com esse nome." : "Não deu pra criar." };
  if (achado) await db.from("ministerio_membros").insert({ ministerio_id: data.id, pessoa_id: achado.id, funcao: "lider", status: "ativo" });
  redirect(`/painel/ministerios/${data.id}`);
}

export async function salvarFuncao(fd: FormData) {
  const ministerioId = id.parse(fd.get("ministerioId"));
  await exigirLider(ministerioId);
  const nome = z.string().trim().min(2).max(60).parse(fd.get("nome"));
  const vagas = z.coerce.number().int().min(0).max(20).parse(fd.get("vagas"));
  const funcaoId = fd.get("funcaoId");
  const db = supabaseAdmin();
  if (funcaoId) await db.from("ministerio_funcoes").update({ nome, vagas_padrao: vagas }).eq("id", id.parse(funcaoId)).eq("ministerio_id", ministerioId);
  else {
    const { count } = await db.from("ministerio_funcoes").select("id", { count: "exact", head: true }).eq("ministerio_id", ministerioId);
    await db.from("ministerio_funcoes").insert({ ministerio_id: ministerioId, nome, vagas_padrao: vagas, ordem: (count ?? 0) + 1 });
  }
  refresh();
}

const Modelo = z.object({
  ministerioId: z.guid(),
  tipo: z.enum(["culto", "ensaio", "evento", "outro"]),
  titulo: z.string().trim().min(2).max(120),
  diaSemana: z.coerce.number().int().min(0).max(6),
  hora: z.string().regex(/^\d{2}:\d{2}$/),
  duracaoMin: z.coerce.number().int().min(15).max(600),
});

export async function criarModelo(fd: FormData) {
  const d = Modelo.parse(Object.fromEntries(fd));
  await exigirLider(d.ministerioId);
  await supabaseAdmin().from("agenda_modelos").insert({
    ministerio_id: d.ministerioId,
    tipo: d.tipo,
    titulo: d.titulo,
    dia_semana: d.diaSemana,
    horario: d.hora,
    duracao_min: d.duracaoMin,
  });
  refresh();
}

export async function desativarModelo(fd: FormData) {
  const ministerioId = id.parse(fd.get("ministerioId"));
  await exigirLider(ministerioId);
  await supabaseAdmin().from("agenda_modelos").update({ ativo: false }).eq("id", id.parse(fd.get("modeloId"))).eq("ministerio_id", ministerioId);
  refresh();
}

// ---------------------------------------------------------------------
// Músicas e repertório
// ---------------------------------------------------------------------

const urlHttps = z.preprocess((v) => (typeof v === "string" && v.trim() ? v.trim() : null), z.url({ protocol: /^https$/ }).max(500).nullable());

const Musica = z.object({
  ministerioId: z.guid(),
  titulo: z.string().trim().min(1).max(150),
  artista: texto(120),
  tom: z.preprocess((v) => (typeof v === "string" && v.trim() ? v.trim() : null), z.string().regex(TOM, "Tom inválido").nullable()),
  bpm: z.preprocess((v) => (v ? Number(v) : null), z.number().int().min(30).max(260).nullable()),
  linkCifra: urlHttps,
  linkVideo: urlHttps,
});

export async function criarMusica(fd: FormData) {
  const d = Musica.parse(Object.fromEntries(fd));
  await exigirLider(d.ministerioId);
  await supabaseAdmin().from("musicas").insert({
    ministerio_id: d.ministerioId,
    titulo: d.titulo,
    artista: d.artista,
    tom_original: d.tom,
    bpm: d.bpm,
    link_cifra: d.linkCifra,
    link_video: d.linkVideo,
  });
  refresh();
}

/** Líder ou quem está escalado como Ministro naquele compromisso. */
async function podeEditarRepertorio(cid: string) {
  const p = await pessoaId();
  const c = await compromisso(cid);
  if (await lideraMinisterio(p, c.ministerio_id)) return { p, c, lider: true };
  const { data } = await supabaseAdmin()
    .from("escalas")
    .select("id, ministerio_funcoes!inner(nome)")
    .eq("compromisso_id", cid)
    .eq("pessoa_id", p)
    .neq("status", "recusado")
    .ilike("ministerio_funcoes.nome", "ministr%")
    .maybeSingle();
  if (!data) falha("Só o ministro do dia ou a liderança mexem no repertório.");
  if (c.repertorio_status === "aprovado") falha("Repertório já aprovado. Fala com a liderança.");
  return { p, c, lider: false };
}

export async function adicionarRepertorio(fd: FormData) {
  const cid = id.parse(fd.get("compromissoId"));
  const { p, c } = await podeEditarRepertorio(cid);
  const musicaId = id.parse(fd.get("musicaId"));
  const tomIn = String(fd.get("tom") ?? "").trim();
  if (tomIn && !TOM.test(tomIn)) falha("Tom inválido (ex.: G, F#, Bbm).");
  const db = supabaseAdmin();
  const { data: m } = await db.from("musicas").select("id, tom_original").eq("id", musicaId).eq("ministerio_id", c.ministerio_id).maybeSingle();
  if (!m) falha("Música não encontrada.");
  const { data: meu } = await db.from("musica_tons").select("tom").eq("musica_id", musicaId).eq("pessoa_id", p).maybeSingle();
  const { data: ult } = await db.from("repertorio_itens").select("ordem").eq("compromisso_id", cid).order("ordem", { ascending: false }).limit(1).maybeSingle();
  await db.from("repertorio_itens").insert({
    compromisso_id: cid,
    musica_id: musicaId,
    ordem: (ult?.ordem ?? 0) + 1,
    tom: tomIn || meu?.tom || m.tom_original,
    ministro_id: p,
  });
  if (c.repertorio_status !== "rascunho") await db.from("compromissos").update({ repertorio_status: "rascunho" }).eq("id", cid);
  refresh();
}

export async function removerRepertorio(fd: FormData) {
  const cid = id.parse(fd.get("compromissoId"));
  await podeEditarRepertorio(cid);
  await supabaseAdmin().from("repertorio_itens").delete().eq("id", id.parse(fd.get("itemId"))).eq("compromisso_id", cid);
  refresh();
}

export async function enviarRepertorio(fd: FormData) {
  const cid = id.parse(fd.get("compromissoId"));
  const { lider } = await podeEditarRepertorio(cid);
  const agora = new Date().toISOString();
  // Se quem envia é da liderança, já fica aprovado
  await supabaseAdmin()
    .from("compromissos")
    .update(lider ? { repertorio_status: "aprovado", repertorio_enviado_em: agora, repertorio_aprovado_em: agora } : { repertorio_status: "enviado", repertorio_enviado_em: agora })
    .eq("id", cid);
  refresh();
}

export async function aprovarRepertorio(fd: FormData) {
  const c = await compromisso(id.parse(fd.get("compromissoId")));
  await exigirLider(c.ministerio_id);
  await supabaseAdmin().from("compromissos").update({ repertorio_status: "aprovado", repertorio_aprovado_em: new Date().toISOString() }).eq("id", c.id);
  refresh();
}
