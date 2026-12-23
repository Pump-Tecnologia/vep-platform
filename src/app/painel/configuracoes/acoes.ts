"use server";

import { randomInt } from "node:crypto";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { organizacoesQueAdministra, permissoesValidas, podeConceder, podeCriarLogin, type Perfil } from "@/lib/acessos";
import { usuarioAtual } from "@/lib/auth";
import { pessoaDaBusca } from "@/lib/pessoas";
import { igrejasCom, pode } from "@/lib/permissoes";
import { supabaseAdmin } from "@/lib/supabase/admin";

export type Resultado = { ok: boolean; erro?: string; aviso?: string } | null;

const SEM_LOGIN = { ok: false, erro: "Faça login de novo." };
const ou = (v: FormDataEntryValue | null) => String(v ?? "").trim() || null;

async function carregarPerfil(id: string) {
  const { data } = await supabaseAdmin().from("perfis").select("*").eq("id", id).maybeSingle();
  return data as Perfil | null;
}

// ------------------------------------------------------------- acessos
export async function concederAcesso(_: Resultado, fd: FormData): Promise<Resultado> {
  const u = await usuarioAtual();
  if (!u) return SEM_LOGIN;
  const r = z.object({ pessoa: z.string().trim().min(3, "Diga quem vai receber o acesso").max(160), perfil: z.guid(), igreja: z.guid().nullable() })
    .safeParse({ pessoa: fd.get("pessoa"), perfil: fd.get("perfil"), igreja: ou(fd.get("igreja")) });
  if (!r.success) return { ok: false, erro: r.error.issues[0]?.message };
  const perfil = await carregarPerfil(r.data.perfil);
  if (!perfil || !(await podeConceder(u, perfil, r.data.igreja))) return { ok: false, erro: "Você só pode dar acessos que você também tem." };
  const alvo = await pessoaDaBusca(r.data.pessoa, igrejasCom(u.permissoes, "config.acessos"));
  if ("erro" in alvo) return { ok: false, erro: alvo.erro };
  const { error } = await supabaseAdmin().from("acessos").insert({ pessoa_id: alvo.id, perfil_id: perfil.id, igreja_id: r.data.igreja, concedido_por: u.pessoaId });
  if (error?.code === "23505") return { ok: false, erro: `${alvo.nome} já tem esse acesso.` };
  if (error) return { ok: false, erro: "Não deu pra salvar. Tente de novo." };
  refresh();
  return { ok: true, aviso: `${alvo.nome} agora é ${perfil.nome}.` };
}

export async function revogarAcesso(_: Resultado, fd: FormData): Promise<Resultado> {
  const u = await usuarioAtual();
  if (!u) return SEM_LOGIN;
  const id = z.guid().parse(fd.get("id"));
  const db = supabaseAdmin();
  const { data: a } = await db.from("acessos").select("igreja_id, perfis(*)").eq("id", id).maybeSingle();
  if (!a) return { ok: false, erro: "Esse acesso já foi retirado." };
  if (!(await podeConceder(u, a.perfis as unknown as Perfil, a.igreja_id))) return { ok: false, erro: "Sem permissão." };
  const { error } = await db.from("acessos").delete().eq("id", id);
  if (error) return { ok: false, erro: /administrador geral/.test(error.message) ? "Esse é o último administrador geral. Dê esse acesso pra outra pessoa antes." : "Não deu pra retirar." };
  refresh();
  return { ok: true };
}

/** Cria o login da pessoa com senha provisória, mostrada uma vez pra quem criou. */
export async function criarLogin(_: Resultado, fd: FormData): Promise<Resultado> {
  const u = await usuarioAtual();
  if (!u) return SEM_LOGIN;
  const r = z.object({ pessoa: z.guid(), email: z.email("E-mail inválido") }).safeParse({ pessoa: fd.get("pessoa"), email: String(fd.get("email") ?? "").trim().toLowerCase() });
  if (!r.success) return { ok: false, erro: r.error.issues[0]?.message };
  const db = supabaseAdmin();
  const { data: p } = await db.from("pessoas").select("id, auth_user_id, vinculos(igreja_id)").eq("id", r.data.pessoa).maybeSingle();
  if (!p || !p.vinculos.some((v) => pode(u.permissoes, v.igreja_id, "config.acessos")) || !(await podeCriarLogin(u, p.id))) return { ok: false, erro: "Sem permissão." };
  if (p.auth_user_id) return { ok: false, erro: "Essa pessoa já tem login." };
  const letras = "abcdefghjkmnpqrstuvwxyz23456789";
  const senha = Array.from({ length: 12 }, () => letras[randomInt(letras.length)]).join("");
  const { data: novo, error } = await db.auth.admin.createUser({ email: r.data.email, password: senha, email_confirm: true });
  if (error || !novo.user) return { ok: false, erro: error?.code === "email_exists" ? "Já existe um login com esse e-mail." : "Não deu pra criar o login." };
  // is null: se dois criarem ao mesmo tempo, só um fica; o outro usuário é desfeito
  const { data: ligada, error: e2 } = await db.from("pessoas").update({ auth_user_id: novo.user.id, email: r.data.email }).eq("id", p.id).is("auth_user_id", null).select("id");
  if (e2 || !ligada?.length) {
    await db.auth.admin.deleteUser(novo.user.id);
    return { ok: false, erro: "Não deu pra ligar o login a essa pessoa." };
  }
  return { ok: true, aviso: `Login criado. Senha provisória: ${senha} (anote agora, ela não aparece de novo; a pessoa troca em Perfil).` };
}

// ------------------------------------------------------------- perfis
export async function salvarPerfil(_: Resultado, fd: FormData): Promise<Resultado> {
  const u = await usuarioAtual();
  if (!u) return SEM_LOGIN;
  const orgs = await organizacoesQueAdministra(u.pessoaId);
  const r = z.object({ id: z.guid().nullable(), org: z.guid(), nome: z.string().trim().min(2, "Dê um nome").max(60), descricao: z.string().trim().max(200).nullable() })
    .safeParse({ id: ou(fd.get("id")), org: fd.get("org"), nome: fd.get("nome"), descricao: ou(fd.get("descricao")) });
  if (!r.success) return { ok: false, erro: r.error.issues[0]?.message };
  const atual = r.data.id ? await carregarPerfil(r.data.id) : null;
  if (r.data.id && !atual) return { ok: false, erro: "Perfil não encontrado." };
  if (!orgs.includes(atual?.organizacao_id ?? r.data.org)) return { ok: false, erro: "Só o administrador geral mexe nos perfis." };
  const permissoes = permissoesValidas(fd.getAll("permissao").map(String));
  if (!atual?.acesso_total && !permissoes.length) return { ok: false, erro: "Marque pelo menos uma permissão." };
  const dados = { nome: r.data.nome, descricao: r.data.descricao, permissoes: atual?.acesso_total ? [] : permissoes };
  const db = supabaseAdmin();
  const { error } = atual ? await db.from("perfis").update(dados).eq("id", atual.id) : await db.from("perfis").insert({ ...dados, organizacao_id: r.data.org });
  if (error) return { ok: false, erro: error.code === "23505" ? "Já existe um perfil com esse nome." : "Não deu pra salvar." };
  redirect("/painel/configuracoes/perfis");
}

export async function excluirPerfil(_: Resultado, fd: FormData): Promise<Resultado> {
  const u = await usuarioAtual();
  if (!u) return SEM_LOGIN;
  const perfil = await carregarPerfil(z.guid().parse(fd.get("id")));
  if (!perfil || !(await organizacoesQueAdministra(u.pessoaId)).includes(perfil.organizacao_id)) return { ok: false, erro: "Sem permissão." };
  const db = supabaseAdmin();
  const { count } = await db.from("acessos").select("id", { count: "exact", head: true }).eq("perfil_id", perfil.id);
  if (count) return { ok: false, erro: `Tem ${count} acesso(s) com esse perfil. Retire antes em Acessos.` };
  if (perfil.acesso_total) return { ok: false, erro: "O perfil de administrador não pode ser excluído." };
  await db.from("perfis").delete().eq("id", perfil.id);
  redirect("/painel/configuracoes/perfis");
}

// ------------------------------------------------------------- igrejas
export async function salvarIgreja(_: Resultado, fd: FormData): Promise<Resultado> {
  const u = await usuarioAtual();
  if (!u) return SEM_LOGIN;
  const r = z.object({
    id: z.guid().nullable(),
    nome: z.string().trim().min(3, "Dê um nome").max(120),
    cidade: z.string().trim().max(80).nullable(),
    uf: z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/, "UF com 2 letras").nullable(),
    endereco: z.string().trim().max(200).nullable(),
    pix_chave: z.string().trim().max(140).nullable(),
    pix_nome: z.string().trim().max(120).nullable(),
    youtube_url: z.string().trim().startsWith("https://", "O link do YouTube começa com https://").max(300).nullable(),
    instagram_url: z.string().trim().startsWith("https://", "O link do Instagram começa com https://").max(300).nullable(),
  }).safeParse({ id: ou(fd.get("id")), nome: fd.get("nome"), cidade: ou(fd.get("cidade")), uf: ou(fd.get("uf")),
    endereco: ou(fd.get("endereco")), pix_chave: ou(fd.get("pix_chave")), pix_nome: ou(fd.get("pix_nome")), youtube_url: ou(fd.get("youtube_url")), instagram_url: ou(fd.get("instagram_url")),
  });
  if (!r.success) return { ok: false, erro: r.error.issues[0]?.message };
  const { id, ...dados } = r.data;
  const db = supabaseAdmin();
  if (id) {
    if (!pode(u.permissoes, id, "config.igrejas")) return { ok: false, erro: "Sem permissão nesta igreja." };
    const { error } = await db.from("igrejas").update(dados).eq("id", id);
    if (error) return { ok: false, erro: "Não deu pra salvar." };
  } else {
    const [org] = await organizacoesQueAdministra(u.pessoaId);
    if (!org) return { ok: false, erro: "Só o administrador geral cria igreja." };
    const { data: sede } = await db.from("igrejas").select("id").eq("organizacao_id", org).is("sede_id", null).order("created_at").limit(1).maybeSingle();
    const slug = dados.nome.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    const { error } = await db.from("igrejas").insert({ ...dados, slug, organizacao_id: org, sede_id: sede?.id ?? null });
    if (error) return { ok: false, erro: error.code === "23505" ? "Já existe uma igreja com esse nome." : "Não deu pra criar." };
  }
  refresh();
  return { ok: true, aviso: "Salvo." };
}

// ------------------------------------------------------------- lembretes
/** Guarda a versão da igreja; o texto padrão do sistema continua intacto. */
export async function salvarLembrete(_: Resultado, fd: FormData): Promise<Resultado> {
  const u = await usuarioAtual();
  if (!u) return SEM_LOGIN;
  const r = z.object({ igreja: z.guid(), codigo: z.string().max(60), titulo: z.string().trim().min(2, "Escreva o título").max(80), corpo: z.string().trim().min(2, "Escreva o texto").max(300) })
    .safeParse({ igreja: fd.get("igreja"), codigo: fd.get("codigo"), titulo: fd.get("titulo"), corpo: fd.get("corpo") });
  if (!r.success) return { ok: false, erro: r.error.issues[0]?.message };
  if (!pode(u.permissoes, r.data.igreja, "config.lembretes")) return { ok: false, erro: "Sem permissão nesta igreja." };
  const db = supabaseAdmin();
  const { data: padrao } = await db.from("regras_lembrete").select("offset_min").eq("codigo", r.data.codigo).is("igreja_id", null).maybeSingle();
  if (!padrao) return { ok: false, erro: "Lembrete não encontrado." };
  const { data: propria } = await db.from("regras_lembrete").select("offset_min").eq("codigo", r.data.codigo).eq("igreja_id", r.data.igreja).maybeSingle();
  const { error } = await db.from("regras_lembrete").upsert(
    { igreja_id: r.data.igreja, codigo: r.data.codigo, titulo: r.data.titulo, corpo: r.data.corpo, ativa: fd.get("ativa") === "1", offset_min: (propria ?? padrao).offset_min },
    { onConflict: "igreja_id,codigo" },
  );
  if (error) return { ok: false, erro: "Não deu pra salvar." };
  refresh();
  return { ok: true, aviso: "Salvo." };
}
