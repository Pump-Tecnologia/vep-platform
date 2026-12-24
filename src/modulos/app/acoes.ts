"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { ligarPorEmail, sessaoNova } from "@/lib/app/conta";
import { minhasIgrejas } from "@/lib/app/membro";
import { usuarioAtual } from "@/lib/auth";
import { cpfValido } from "@/lib/inscricao";
import { supabaseAdmin } from "@/lib/supabase/admin";

export type Resultado = { ok: boolean; erro?: string } | null;
const SEM_LOGIN = { ok: false, erro: "Faça login de novo." };

const digitos = z.string().transform((v) => v.replace(/\D/g, ""));
const telefone = digitos.refine((v) => /^\d{10,11}$/.test(v), "Telefone com DDD");
const nascimento = z.string().refine((v) => /^\d{4}-\d{2}-\d{2}$/.test(v) && v > "1900-01-01" && Date.parse(v) <= Date.now(), "Confira a data de nascimento");
const cpf = digitos.refine((v) => !v || cpfValido(v), "CPF inválido").transform((v) => v || null);
const nome = z.string().trim().min(3, "Escreva o nome completo").max(120);
const campos = (fd: FormData) => Object.fromEntries([...fd].filter(([, v]) => typeof v === "string")) as Record<string, string>;
const primeiroNome = (n: string) => n.trim().split(/\s+/)[0].normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

// ------------------------------------------------------------- entrada
/** Primeiro acesso de quem não estava no cadastro: cria a pessoa e, se já parecia existir, pede pra igreja conferir. */
export async function concluirCadastro(_: Resultado, fd: FormData): Promise<Resultado> {
  const s = await sessaoNova();
  if (!s) redirect("/login");
  const r = z.object({ nome, telefone, igreja: z.guid("Escolha a igreja") }).safeParse(campos(fd));
  if (!r.success) return { ok: false, erro: r.error.issues[0]?.message };
  const db = supabaseAdmin();
  const { data: ja } = await db.from("pessoas").select("id").eq("auth_user_id", s.authId).maybeSingle();
  if (!ja && !(await ligarPorEmail(s))) {
    const { data: igreja } = await db.from("igrejas").select("id, organizacao_id").eq("id", r.data.igreja).eq("ativa", true).maybeSingle();
    if (!igreja) return { ok: false, erro: "Escolha a igreja." };
    // Mesmo telefone e mesmo primeiro nome: provavelmente o líder já tinha cadastrado
    const { data: parecidas } = await db.from("pessoas").select("id, nome, vinculos!inner(igrejas!inner(organizacao_id))").eq("telefone", r.data.telefone).is("auth_user_id", null).eq("vinculos.igrejas.organizacao_id", igreja.organizacao_id).limit(10);
    const { data: nova, error } = await db.from("pessoas").insert({ nome: r.data.nome, telefone: r.data.telefone, email: s.provado ? s.email : null, auth_user_id: s.authId }).select("id").single();
    if (error?.code === "23505") redirect("/app");
    if (error) return { ok: false, erro: "Não deu pra salvar. Tente de novo." };
    await db.from("vinculos").insert({ pessoa_id: nova.id, igreja_id: igreja.id, status: "visitante" });
    const antiga = parecidas?.find((p) => primeiroNome(p.nome) === primeiroNome(r.data.nome));
    if (antiga) await db.from("solicitacoes").insert({ igreja_id: igreja.id, pessoa_id: nova.id, tipo: "conta", cadastro_id: antiga.id });
  }
  redirect("/app");
}

// ------------------------------------------------------------- perfil
export async function salvarPerfil(_: Resultado, fd: FormData): Promise<Resultado> {
  const u = await usuarioAtual();
  if (!u) return SEM_LOGIN;
  const r = z.object({ nome, telefone, data_nascimento: nascimento.or(z.literal("").transform(() => null)), sexo: z.enum(["M", "F"]).or(z.literal("").transform(() => null)), cpf: cpf.optional() }).safeParse(campos(fd));
  if (!r.success) return { ok: false, erro: r.error.issues[0]?.message };
  const { cpf: novoCpf, ...dados } = r.data;
  const db = supabaseAdmin();
  const { error } = await db.from("pessoas").update(dados).eq("id", u.pessoaId);
  if (error) return { ok: false, erro: "Não deu pra salvar." };
  // CPF só entra uma vez; corrigir depois é com a secretaria
  if (novoCpf) {
    const { error: e } = await db.from("pessoas").update({ cpf: novoCpf }).eq("id", u.pessoaId).is("cpf", null);
    if (e) return { ok: false, erro: e.code === "23505" ? "Esse CPF está em outro cadastro. Fale com a secretaria." : "Não deu pra salvar o CPF." };
  }
  refresh();
  return { ok: true };
}

export async function salvarDependente(_: Resultado, fd: FormData): Promise<Resultado> {
  const u = await usuarioAtual();
  if (!u) return SEM_LOGIN;
  const r = z.object({
    id: z.guid().or(z.literal("").transform(() => null)), nome, data_nascimento: nascimento, sexo: z.enum(["M", "F"], "Escolha menino ou menina"), cpf,
    parentesco: z.string().trim().min(2, "Diga o que você é dele(a)").max(40),
  }).safeParse(campos(fd));
  if (!r.success) return { ok: false, erro: r.error.issues[0]?.message };
  const { id, parentesco, ...dados } = r.data;
  const adulto = new Date(`${dados.data_nascimento}T12:00:00Z`);
  adulto.setUTCFullYear(adulto.getUTCFullYear() + 18);
  if (adulto.getTime() <= Date.now()) return { ok: false, erro: "Maior de idade cria a própria conta." };
  const db = supabaseAdmin();
  // Nunca liga a um cadastro que já existe: senão qualquer um viraria responsável de uma criança pelo CPF
  const repetido = "Esse CPF já está no cadastro da igreja. Peça pra secretaria ligar vocês.";
  if (id) {
    const { data: meu } = await db.from("responsaveis").select("menor_id").eq("menor_id", id).eq("responsavel_id", u.pessoaId).maybeSingle();
    if (!meu) return { ok: false, erro: "Sem permissão." };
    const { error } = await db.from("pessoas").update(dados).eq("id", id);
    if (error) return { ok: false, erro: error.code === "23505" ? repetido : "Não deu pra salvar." };
    await db.from("responsaveis").update({ parentesco }).eq("menor_id", id).eq("responsavel_id", u.pessoaId);
  } else {
    const { count } = await db.from("responsaveis").select("menor_id", { count: "exact", head: true }).eq("responsavel_id", u.pessoaId);
    if ((count ?? 0) >= 15) return { ok: false, erro: "Fale com a secretaria pra cadastrar mais gente." };
    const { data: novo, error } = await db.from("pessoas").insert(dados).select("id").single();
    if (error) return { ok: false, erro: error.code === "23505" ? repetido : "Não deu pra salvar." };
    await db.from("responsaveis").insert({ menor_id: novo.id, responsavel_id: u.pessoaId, parentesco });
    const igreja = (await minhasIgrejas(u.pessoaId))[0];
    if (igreja) await db.from("vinculos").insert({ pessoa_id: novo.id, igreja_id: igreja.id, status: "frequentador" });
  }
  refresh();
  return { ok: true };
}

/** Tira da família. O cadastro da criança continua na igreja. */
export async function tirarDependente(fd: FormData) {
  const u = await usuarioAtual();
  if (!u) redirect("/login");
  await supabaseAdmin().from("responsaveis").delete().eq("menor_id", z.guid().parse(fd.get("id"))).eq("responsavel_id", u.pessoaId);
  refresh();
}

// ------------------------------------------------------------- modo evento
/** Entra no Modo Evento (ligado=1) ou sai dele. Entrar num evento tira do outro. */
export async function definirModoEvento(_: Resultado, fd: FormData): Promise<Resultado> {
  const u = await usuarioAtual();
  if (!u) return SEM_LOGIN;
  const r = z.object({ evento_id: z.guid(), ligado: z.enum(["1", "0"]) }).safeParse(campos(fd));
  if (!r.success) return { ok: false, erro: "Evento inválido." };
  const { data, error } = await supabaseAdmin().rpc("definir_modo_evento", { p_pessoa: u.pessoaId, p_evento: r.data.evento_id, p_ligado: r.data.ligado === "1" });
  if (error) return { ok: false, erro: "Não deu pra trocar. Tente de novo." };
  if (!data) return { ok: false, erro: "Você ainda não tem ingresso confirmado nesse evento." };
  refresh();
  return { ok: true };
}

// ------------------------------------------------------------- pedidos pra igreja
const Pedido = z.object({
  tipo: z.enum(["oracao", "conversa", "batismo", "visita", "servir", "exclusao"]),
  ministerio: z.guid().optional(),
  texto: z.string().trim().max(2000, "Texto muito longo").optional().transform((v) => v || null),
  com_lider: z.string().optional(),
});

export async function pedir(_: Resultado, fd: FormData): Promise<Resultado> {
  const u = await usuarioAtual();
  if (!u) return SEM_LOGIN;
  const r = Pedido.safeParse(campos(fd));
  if (!r.success) return { ok: false, erro: r.error.issues[0]?.message };
  const d = r.data;
  if (d.tipo === "oracao" && !d.texto) return { ok: false, erro: "Escreva o pedido." };
  const igrejas = await minhasIgrejas(u.pessoaId);
  let igrejaId = igrejas[0]?.id;
  const db = supabaseAdmin();
  if (d.tipo === "servir") {
    const { data: m } = await db.from("ministerios").select("igreja_id, ministerio_membros(pessoa_id)").eq("id", d.ministerio ?? "").eq("ativo", true).eq("ministerio_membros.pessoa_id", u.pessoaId).neq("ministerio_membros.status", "saiu").maybeSingle();
    if (!m || !igrejas.some((i) => i.id === m.igreja_id)) return { ok: false, erro: "Ministério não encontrado." };
    if (m.ministerio_membros.length) return { ok: false, erro: "Você já está nesse ministério." };
    igrejaId = m.igreja_id;
  }
  if (!igrejaId) return { ok: false, erro: "Seu cadastro ainda não está em uma igreja. Fale com a secretaria." };
  if (d.tipo === "oracao") {
    const { count } = await db.from("solicitacoes").select("id", { count: "exact", head: true }).eq("pessoa_id", u.pessoaId).eq("tipo", "oracao").eq("status", "aberta");
    if ((count ?? 0) >= 10) return { ok: false, erro: "Você tem 10 pedidos abertos. Encerre algum antes." };
  }
  const { error } = await db.from("solicitacoes").insert({
    igreja_id: igrejaId, pessoa_id: u.pessoaId, tipo: d.tipo, ministerio_id: d.tipo === "servir" ? d.ministerio : null, texto: d.texto,
    com_lider: d.com_lider === "1" && ["oracao", "visita"].includes(d.tipo),
  });
  if (error) return { ok: false, erro: error.code === "23505" ? "Você já pediu. É só aguardar o retorno." : "Não deu pra enviar." };
  refresh();
  return { ok: true };
}

export async function cancelarPedido(fd: FormData) {
  const u = await usuarioAtual();
  if (!u) redirect("/login");
  await supabaseAdmin().from("solicitacoes").update({ status: "cancelada" }).eq("id", z.guid().parse(fd.get("id"))).eq("pessoa_id", u.pessoaId).in("status", ["aberta", "em_andamento"]);
  refresh();
}

/** Abriu a tela de avisos: zera o sino. */
export async function marcarLidas() {
  const u = await usuarioAtual();
  if (!u) return;
  const agora = new Date().toISOString();
  await supabaseAdmin().from("notificacoes").update({ lida_em: agora }).eq("pessoa_id", u.pessoaId).is("lida_em", null).lte("agendada_para", agora);
}
