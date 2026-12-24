"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { usuarioAtual } from "@/lib/auth";
import { alcanceEstudos, editaCelula, estruturasGeridas, pessoaPorTelefone, supervisionaCelula } from "@/lib/celulas/acesso";
import { minhaCelula } from "@/lib/celulas/minha";
import { hojeBR } from "@/lib/datas";

const Relatorio = z.object({
  encontroId: z.guid(),
  ambiente: z.enum(["app", "painel"]),
  presentes: z.array(z.guid()).max(200),
  visitantes: z
    .array(z.object({ nome: z.string().trim().min(2).max(120), telefone: z.string().trim().max(20).optional(), decidiu: z.boolean().optional() }))
    .max(50),
  decisoes: z.number().int().min(0).max(200),
  ofertaCentavos: z.number().int().min(0).max(100_000_00).nullable(),
  observacoes: z.string().trim().max(2000).nullable(),
  /** A célula foi junto a um culto ou evento: não gera falta nem entra na média. */
  externo: z.boolean().default(false),
  local: z.string().trim().max(200).nullable().default(null),
  /** Quem se converteu ou reconciliou, entre os participantes. Visitante novo vai com `decidiu`. */
  decididos: z.array(z.guid()).max(200).default([]),
  /** Só líder, supervisão da rede e pastoral leem. */
  oracao: z.string().trim().max(2000).nullable().default(null),
});

export type ResultadoRelatorio = { ok: true } | { ok: false; erro: string };

async function encontroAutorizado(encontroId: string) {
  const u = await usuarioAtual();
  if (!u) return { erro: "Faça login de novo." } as const;
  const { data: enc } = await supabaseAdmin().from("encontros").select("id, celula_id").eq("id", encontroId).maybeSingle();
  if (!enc) return { erro: "Encontro não encontrado." } as const;
  if (!(await editaCelula(u, enc.celula_id))) return { erro: "Sem permissão nesta célula." } as const;
  return { pessoaId: u.pessoaId, celulaId: enc.celula_id } as const;
}

export async function enviarRelatorio(dados: z.input<typeof Relatorio>): Promise<ResultadoRelatorio> {
  const r = Relatorio.safeParse(dados);
  if (!r.success) return { ok: false, erro: "Confere os campos: " + r.error.issues[0]?.message };
  const acesso = await encontroAutorizado(r.data.encontroId);
  if ("erro" in acesso) return { ok: false, erro: acesso.erro! };

  const { error } = await supabaseAdmin().rpc("enviar_relatorio", {
    p_encontro: r.data.encontroId,
    p_presentes: r.data.presentes,
    p_visitantes: r.data.visitantes,
    p_decisoes: r.data.decisoes,
    p_oferta_centavos: r.data.ofertaCentavos,
    p_observacoes: r.data.observacoes,
    p_autor: acesso.pessoaId,
    p_externo: r.data.externo,
    p_local: r.data.local,
    p_decididos: r.data.decididos,
    p_oracao: r.data.oracao,
  });
  if (error) return { ok: false, erro: error.message };
  redirect(`${r.data.ambiente === "painel" ? "/painel/celulas" : "/app/celula"}/${acesso.celulaId}?relatorio=ok`);
}

/** Desmarca o encontro. O motivo é obrigatório: supervisão e pastor leem depois. */
export async function cancelarEncontro(_: Resultado | null, fd: FormData): Promise<Resultado> {
  const r = z.object({ encontroId: z.guid(), motivo: z.string().trim().min(3, "Conte o motivo.").max(300) }).safeParse(Object.fromEntries(fd));
  if (!r.success) return { ok: false, erro: r.error.issues[0].message };
  const acesso = await encontroAutorizado(r.data.encontroId);
  if ("erro" in acesso) return { ok: false, erro: acesso.erro! };
  const { error } = await supabaseAdmin()
    .from("encontros")
    .update({ status: "cancelado", motivo_cancelamento: r.data.motivo })
    .eq("id", r.data.encontroId)
    .eq("status", "previsto");
  if (error) return { ok: false, erro: "Não deu pra salvar. Tente de novo." };
  refresh();
  return { ok: true };
}

/** "Eu vou" do integrante no próximo encontro da célula dele. */
export async function confirmarPresenca(_: Resultado | null, fd: FormData): Promise<Resultado> {
  const r = z.object({ encontroId: z.guid(), vai: z.enum(["1", "0"]) }).safeParse(Object.fromEntries(fd));
  const u = await usuarioAtual();
  if (!r.success || !u) return { ok: false, erro: "Faça login de novo." };
  const db = supabaseAdmin();
  const { data: e } = await db.from("encontros").select("celula_id, inicio, status").eq("id", r.data.encontroId).maybeSingle();
  if (!e || e.status !== "previsto" || Date.parse(e.inicio) < Date.now()) return { ok: false, erro: "Esse encontro não aceita mais resposta." };
  if ((await minhaCelula(u.pessoaId))?.celula.id !== e.celula_id) return { ok: false, erro: "Essa não é a sua célula." };
  const { error } = await db.from("encontro_confirmacoes").upsert({ encontro_id: r.data.encontroId, pessoa_id: u.pessoaId, vai: r.data.vai === "1", updated_at: new Date().toISOString() });
  if (error) return { ok: false, erro: "Não deu pra salvar. Tente de novo." };
  refresh();
  return { ok: true };
}

export async function confirmarAnfitriao(formData: FormData) {
  const id = z.guid().parse(formData.get("encontroId"));
  const acesso = await encontroAutorizado(id);
  if ("erro" in acesso) throw new Error(acesso.erro);
  await supabaseAdmin().from("encontros").update({ anfitriao_confirmado: true }).eq("id", id);
  refresh();
}

async function acompanhamentoAutorizado(id: string) {
  const u = await usuarioAtual();
  if (!u) return { erro: "Faça login de novo." } as const;
  const { data: a } = await supabaseAdmin().from("acompanhamentos").select("responsavel_id, celula_id, pessoa_id, motivo").eq("id", id).maybeSingle();
  if (!a) return { erro: "Não encontrado." } as const;
  const permitido = a.responsavel_id === u.pessoaId || (a.celula_id && (await editaCelula(u, a.celula_id)));
  return permitido ? { a } : ({ erro: "Sem permissão." } as const);
}

export async function registrarContato(formData: FormData) {
  const id = z.guid().parse(formData.get("acompanhamentoId"));
  const concluir = formData.get("concluir") === "1";
  const acesso = await acompanhamentoAutorizado(id);
  if ("erro" in acesso) throw new Error(acesso.erro);
  await supabaseAdmin()
    .from("acompanhamentos")
    .update({ ultimo_contato: new Date().toISOString(), status: concluir ? "concluido" : "em_andamento" })
    .eq("id", id);
  refresh();
}

/**
 * Muda onde o visitante está. "Retornou" não entra aqui: sai sozinho da lista de presença.
 * Integrar um frequentador faz dele membro da célula, e o banco fecha o acompanhamento.
 */
export async function mudarSituacao(_: Resultado | null, fd: FormData): Promise<Resultado> {
  const r = z.object({ id: z.guid(), situacao: z.enum(["contactado", "integrado", "perdido"]) }).safeParse({ id: fd.get("acompanhamentoId"), situacao: fd.get("situacao") });
  if (!r.success) return { ok: false, erro: "Situação inválida." };
  const acesso = await acompanhamentoAutorizado(r.data.id);
  if ("erro" in acesso) return { ok: false, erro: acesso.erro };
  const { a } = acesso;
  const db = supabaseAdmin();
  if (r.data.situacao === "integrado" && a.celula_id && a.motivo !== "decisao") {
    const { data: atual, error } = await db.from("celula_participantes").select("id, celula_id, funcao").eq("pessoa_id", a.pessoa_id).is("ate", null).maybeSingle();
    if (error) return { ok: false, erro: "Não deu pra salvar. Tente de novo." };
    if (atual && atual.celula_id !== a.celula_id) return { ok: false, erro: "Essa pessoa já está em outra célula." };
    const { error: falhou } = atual
      ? await db.from("celula_participantes").update({ funcao: atual.funcao === "frequentador" ? "membro" : atual.funcao }).eq("id", atual.id)
      : await db.from("celula_participantes").insert({ celula_id: a.celula_id, pessoa_id: a.pessoa_id, funcao: "membro" });
    if (falhou) return { ok: false, erro: "Não deu pra salvar. Tente de novo." };
  }
  const { error } = await db
    .from("acompanhamentos")
    .update(
      r.data.situacao === "contactado"
        ? { status: "em_andamento", ultimo_contato: new Date().toISOString() }
        : { status: r.data.situacao === "integrado" ? "concluido" : "perdido" },
    )
    .eq("id", r.data.id);
  if (error) return { ok: false, erro: "Não deu pra salvar. Tente de novo." };
  refresh();
  return { ok: true };
}

// ---------------------------------------------------------------------
// Supervisão: visita à célula
// ---------------------------------------------------------------------
const texto = (max: number) => z.string().trim().max(max).transform((t) => t || null);
const dia = z.union([z.iso.date(), z.literal("")]).transform((d) => d || null);

const Visita = z
  .object({
    celulaId: z.guid(),
    data: z.iso.date(),
    feedback: z.string().trim().min(3, "Conte em uma frase como foi.").max(2000),
    pontos: texto(2000),
    plano: texto(2000),
    prazo: dia,
  })
  .refine((v) => v.data <= hojeBR(), "A visita não pode ser no futuro.")
  .refine((v) => v.plano || !v.prazo, "Escreva o plano de ação antes do prazo.");

export async function registrarVisita(_: Resultado | null, fd: FormData): Promise<Resultado> {
  const u = await usuarioAtual();
  if (!u) return { ok: false, erro: "Faça login de novo." };
  const r = Visita.safeParse({
    celulaId: fd.get("celulaId"),
    data: fd.get("data"),
    feedback: fd.get("feedback") ?? "",
    pontos: fd.get("pontos") ?? "",
    plano: fd.get("plano") ?? "",
    prazo: fd.get("prazo") ?? "",
  });
  if (!r.success) return { ok: false, erro: r.error.issues[0]?.message };
  if (!(await supervisionaCelula(u, r.data.celulaId))) return { ok: false, erro: "Só a supervisão registra visita." };
  const { error } = await supabaseAdmin().from("supervisao_visitas").insert({
    celula_id: r.data.celulaId,
    supervisor_id: u.pessoaId,
    data: r.data.data,
    feedback: r.data.feedback,
    pontos_atencao: r.data.pontos,
    plano_acao: r.data.plano,
    plano_prazo: r.data.prazo,
  });
  if (error) return { ok: false, erro: "Não deu pra salvar. Tente de novo." };
  refresh();
  return { ok: true };
}

export async function concluirPlano(_: Resultado | null, fd: FormData): Promise<Resultado> {
  const u = await usuarioAtual();
  if (!u) return { ok: false, erro: "Faça login de novo." };
  const id = z.guid().safeParse(fd.get("visitaId"));
  if (!id.success) return { ok: false, erro: "Visita inválida." };
  const db = supabaseAdmin();
  const { data: v } = await db.from("supervisao_visitas").select("celula_id").eq("id", id.data).maybeSingle();
  if (!v || !(await supervisionaCelula(u, v.celula_id))) return { ok: false, erro: "Sem permissão." };
  const { error } = await db.from("supervisao_visitas").update({ plano_concluido_em: hojeBR() }).eq("id", id.data).not("plano_acao", "is", null);
  if (error) return { ok: false, erro: "Não deu pra salvar. Tente de novo." };
  refresh();
  return { ok: true };
}

// ---------------------------------------------------------------------
// Gestão: estudo da semana, nova célula, pessoas da célula
// ---------------------------------------------------------------------
const telefone = z
  .string()
  .trim()
  .transform((t) => t.replace(/\D/g, ""))
  .refine((t) => t === "" || /^\d{10,11}$/.test(t), "Telefone com DDD, só números")
  .transform((t) => t || null);

export type Resultado = { ok: boolean; erro?: string };

const Estudo = z.object({
  igrejaId: z.guid(),
  estruturaId: z.guid().nullable(),
  semana: z.iso.date(),
  titulo: z.string().trim().min(3).max(200),
  texto: z.string().trim().max(20000).nullable(),
  arquivoUrl: z.url().max(1000).nullable(),
});

export async function publicarEstudo(_: Resultado | null, fd: FormData): Promise<Resultado> {
  const u = await usuarioAtual();
  if (!u) return { ok: false, erro: "Faça login de novo." };
  const estr = String(fd.get("estrutura") ?? "");
  const r = Estudo.safeParse({
    igrejaId: fd.get("igreja"),
    estruturaId: estr || null,
    semana: fd.get("semana"),
    titulo: fd.get("titulo"),
    texto: String(fd.get("texto") ?? "") || null,
    arquivoUrl: String(fd.get("arquivo") ?? "") || null,
  });
  if (!r.success) return { ok: false, erro: r.error.issues[0]?.message };
  const g = await alcanceEstudos(u);
  if (r.data.estruturaId) {
    // A igreja vem da rede escolhida, nunca do formulário
    const { data: e } = await supabaseAdmin().from("estruturas").select("igreja_id").eq("id", r.data.estruturaId).maybeSingle();
    if (!e) return { ok: false, erro: "Rede não encontrada." };
    r.data.igrejaId = e.igreja_id;
  }
  const permitido = g.igrejas.includes(r.data.igrejaId) || (!!r.data.estruturaId && g.estruturas.includes(r.data.estruturaId));
  if (!permitido) return { ok: false, erro: "Sem permissão pra publicar aqui." };
  // semana = segunda-feira da data escolhida
  const d = new Date(r.data.semana + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  const db = supabaseAdmin();
  const semana = d.toISOString().slice(0, 10);
  const linha = {
    igreja_id: r.data.igrejaId,
    estrutura_id: r.data.estruturaId,
    semana,
    titulo: r.data.titulo,
    texto: r.data.texto,
    arquivo_url: r.data.arquivoUrl,
    publicado: true,
  };
  let busca = db.from("estudos").select("id").eq("igreja_id", r.data.igrejaId).eq("semana", semana);
  busca = r.data.estruturaId ? busca.eq("estrutura_id", r.data.estruturaId) : busca.is("estrutura_id", null);
  const { data: existente } = await busca.maybeSingle();
  const { error } = existente
    ? await db.from("estudos").update(linha).eq("id", existente.id)
    : await db.from("estudos").insert(linha);
  if (error) return { ok: false, erro: error.message };
  await supabaseAdmin().rpc("gerar_encontros", { p_dias: 21 });
  redirect("/painel/celulas/estudos?ok=1");
}

const NovaCelula = z.object({
  estruturaId: z.guid(),
  /** Vazio = nome da rede com a próxima versão (Continuadores 2.0). É o padrão da igreja. */
  nome: z.string().trim().min(2).max(120).nullable(),
  diaSemana: z.coerce.number().int().min(0).max(6),
  horario: z.string().regex(/^\d{2}:\d{2}$/),
  bairro: z.string().trim().max(120).nullable(),
  cidade: z.string().trim().max(120).nullable(),
  sexo: z.enum(["M", "F"]).nullable(),
  idadeMin: z.coerce.number().int().min(0).max(120).nullable(),
  idadeMax: z.coerce.number().int().min(0).max(120).nullable(),
  liderNome: z.string().trim().min(2).max(120),
  liderTelefone: telefone,
});

const vazio = (v: FormDataEntryValue | null) => (v == null || String(v).trim() === "" ? null : String(v));

export async function criarCelula(_: Resultado | null, fd: FormData): Promise<Resultado> {
  const u = await usuarioAtual();
  if (!u) return { ok: false, erro: "Faça login de novo." };
  const r = NovaCelula.safeParse({
    estruturaId: fd.get("estrutura"),
    nome: vazio(fd.get("nome")),
    diaSemana: fd.get("dia"),
    horario: fd.get("horario"),
    bairro: vazio(fd.get("bairro")),
    cidade: vazio(fd.get("cidade")),
    sexo: vazio(fd.get("sexo")),
    idadeMin: vazio(fd.get("idadeMin")),
    idadeMax: vazio(fd.get("idadeMax")),
    liderNome: fd.get("liderNome"),
    liderTelefone: fd.get("liderTelefone") ?? "",
  });
  if (!r.success) return { ok: false, erro: r.error.issues[0]?.message };
  const estrutura = (await estruturasGeridas(u)).find((e) => e.id === r.data.estruturaId);
  if (!estrutura) return { ok: false, erro: "Sem permissão nesta rede." };

  const db = supabaseAdmin();
  const liderId = await pessoaPorTelefone(r.data.liderNome, r.data.liderTelefone);
  const { data: ativa } = await db.from("celula_participantes").select("celula_id").eq("pessoa_id", liderId).is("ate", null).maybeSingle();
  const { data: c, error } = await db
    .from("celulas")
    .insert({
      igreja_id: estrutura.igreja_id,
      estrutura_id: estrutura.id,
      nome: r.data.nome,
      publico: estrutura.publico,
      dia_semana: r.data.diaSemana,
      horario: r.data.horario,
      bairro: r.data.bairro,
      cidade: r.data.cidade,
      sexo: r.data.sexo,
      idade_min: r.data.idadeMin,
      idade_max: r.data.idadeMax,
    })
    .select("id")
    .single();
  if (error) return { ok: false, erro: error.message.replace(/^CELULA: /, "") };
  // líder sai da célula anterior (multiplicação) e entra como líder da nova
  if (ativa) {
    await db.from("celula_participantes").update({ ate: new Date().toISOString().slice(0, 10) }).eq("pessoa_id", liderId).is("ate", null);
    await db.from("celulas").update({ celula_mae_id: ativa.celula_id }).eq("id", c.id);
  }
  await db.from("celula_participantes").insert({ celula_id: c.id, pessoa_id: liderId, funcao: "lider" });
  await db.from("vinculos").upsert({ pessoa_id: liderId, igreja_id: estrutura.igreja_id, status: "membro" }, { onConflict: "pessoa_id,igreja_id" });
  await db.rpc("gerar_encontros", { p_dias: 21 });
  redirect(`/painel/celulas/${c.id}`);
}

const NovaPessoa = z.object({
  celulaId: z.guid(),
  nome: z.string().trim().min(2).max(120),
  telefone,
  funcao: z.enum(["membro", "frequentador", "anfitriao", "lider_treinamento"]),
});

export async function adicionarPessoa(_: Resultado | null, fd: FormData): Promise<Resultado> {
  const u = await usuarioAtual();
  if (!u) return { ok: false, erro: "Faça login de novo." };
  const r = NovaPessoa.safeParse({
    celulaId: fd.get("celulaId"),
    nome: fd.get("nome"),
    telefone: fd.get("telefone") ?? "",
    funcao: fd.get("funcao"),
  });
  if (!r.success) return { ok: false, erro: r.error.issues[0]?.message };
  if (!(await editaCelula(u, r.data.celulaId))) return { ok: false, erro: "Sem permissão." };
  const db = supabaseAdmin();
  const novo = await pessoaPorTelefone(r.data.nome, r.data.telefone);
  const { data: ativa } = await db
    .from("celula_participantes")
    .select("celula_id, celulas(nome)")
    .eq("pessoa_id", novo)
    .is("ate", null)
    .maybeSingle();
  if (ativa && ativa.celula_id !== r.data.celulaId) {
    const outra = (ativa.celulas as unknown as { nome: string } | null)?.nome;
    return { ok: false, erro: `Essa pessoa já é da célula ${outra}. Peça pro líder dela transferir.` };
  }
  if (ativa) {
    await db.from("celula_participantes").update({ funcao: r.data.funcao }).eq("pessoa_id", novo).is("ate", null);
  } else {
    await db.from("celula_participantes").insert({ celula_id: r.data.celulaId, pessoa_id: novo, funcao: r.data.funcao });
  }
  const { data: c } = await db.from("celulas").select("igreja_id").eq("id", r.data.celulaId).single();
  if (c) {
    await db
      .from("vinculos")
      .upsert(
        { pessoa_id: novo, igreja_id: c.igreja_id, status: r.data.funcao === "frequentador" ? "frequentador" : "membro" },
        { onConflict: "pessoa_id,igreja_id", ignoreDuplicates: true },
      );
  }
  refresh();
  return { ok: true };
}

export async function removerPessoa(fd: FormData) {
  const u = await usuarioAtual();
  if (!u) throw new Error("Faça login de novo.");
  const celulaId = z.guid().parse(fd.get("celulaId"));
  const alvo = z.guid().parse(fd.get("pessoaId"));
  if (!(await editaCelula(u, celulaId))) throw new Error("Sem permissão");
  await supabaseAdmin()
    .from("celula_participantes")
    .update({ ate: new Date().toISOString().slice(0, 10) })
    .eq("celula_id", celulaId)
    .eq("pessoa_id", alvo)
    .is("ate", null)
    .neq("funcao", "lider");
  refresh();
}

/** Põe as células da rede no padrão "Rede 1.0, 2.0...". Quem já segue o padrão mantém o número. */
export async function numerarRede(_: Resultado | null, fd: FormData): Promise<Resultado> {
  const u = await usuarioAtual();
  if (!u) return { ok: false, erro: "Faça login de novo." };
  const rede = (await estruturasGeridas(u)).find((e) => e.id === fd.get("rede"));
  if (!rede) return { ok: false, erro: "Sem permissão nesta rede." };
  const { error } = await supabaseAdmin().rpc("numerar_rede", { p_rede: rede.id });
  if (error) {
    const regra = error.message.match(/^CELULA: (.+)$/)?.[1];
    return { ok: false, erro: regra ? regra[0].toUpperCase() + regra.slice(1) : "Não deu pra salvar. Tente de novo." };
  }
  refresh();
  return { ok: true };
}
