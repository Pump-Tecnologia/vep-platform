"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { usuarioAtual } from "@/lib/auth";
import { igrejasCom } from "@/lib/permissoes";
import { supabaseAdmin } from "@/lib/supabase/admin";

export type Resultado = { ok: boolean; erro?: string } | null;

const vazioNulo = z.string().trim().transform((v) => v || null);
const digitos = z.string().transform((v) => v.replace(/\D/g, "") || null);

const Dados = z.object({
  nome: z.string().trim().min(3, "Escreva o nome completo").max(120),
  cpf: digitos.refine((v) => !v || cpfValido(v), "CPF inválido"),
  telefone: digitos.refine((v) => !v || /^\d{10,13}$/.test(v), "Telefone com DDD, só números"),
  email: vazioNulo.refine((v) => !v || z.email().safeParse(v).success, "E-mail inválido"),
  data_nascimento: vazioNulo.refine((v) => !v || (/^\d{4}-\d{2}-\d{2}$/.test(v) && v > "1900-01-01" && Date.parse(v) <= Date.now()), "Data de nascimento inválida"),
  sexo: vazioNulo.refine((v) => !v || v === "M" || v === "F", "Sexo inválido"),
});

function cpfValido(cpf: string) {
  if (!/^\d{11}$/.test(cpf) || /^(\d)\1+$/.test(cpf)) return false;
  const digito = (n: number) => {
    let soma = 0;
    for (let i = 0; i < n; i++) soma += Number(cpf[i]) * (n + 1 - i);
    return ((soma * 10) % 11) % 10;
  };
  return digito(9) === Number(cpf[9]) && digito(10) === Number(cpf[10]);
}

const Vinculo = z.enum(["", "visitante", "frequentador", "membro"]);

/** Cria ou edita. Os vínculos vêm como vinculo:<igreja>; só mexe nas igrejas onde a pessoa logada edita. */
export async function salvarPessoa(_: Resultado, fd: FormData): Promise<Resultado> {
  const u = await usuarioAtual();
  if (!u) return { ok: false, erro: "Faça login de novo." };
  const minhas = igrejasCom(u.permissoes, "pessoas.editar");
  const r = Dados.safeParse(Object.fromEntries(["nome", "cpf", "telefone", "email", "data_nascimento", "sexo"].map((c) => [c, String(fd.get(c) ?? "")])));
  if (!r.success) return { ok: false, erro: r.error.issues[0]?.message };
  const db = supabaseAdmin();
  const id = String(fd.get("id") ?? "") || null;

  const { data: atuais } = id && z.guid().safeParse(id).success ? await db.from("vinculos").select("igreja_id, status").eq("pessoa_id", id) : { data: [] };
  if (!minhas.length || (id && !atuais?.some((v) => minhas.includes(v.igreja_id)))) return { ok: false, erro: "Sem permissão." };

  const novos = minhas.map((igreja) => ({ igreja, status: Vinculo.catch("").parse(String(fd.get(`vinculo:${igreja}`) ?? "")) }));
  const deOutras = (atuais ?? []).some((v) => !minhas.includes(v.igreja_id));
  if (!deOutras && !novos.some((n) => n.status)) return { ok: false, erro: "Escolha o vínculo com pelo menos uma igreja." };

  const { data: p, error } = id
    ? await db.from("pessoas").update(r.data).eq("id", id).select("id").single()
    : await db.from("pessoas").insert(r.data).select("id").single();
  if (error) return { ok: false, erro: error.code === "23505" ? "Já existe uma pessoa com esse CPF." : "Não deu pra salvar." };

  const manter = novos.filter((n) => n.status).map((n) => ({ pessoa_id: p.id, igreja_id: n.igreja, status: n.status }));
  const tirar = novos.filter((n) => !n.status && atuais?.some((v) => v.igreja_id === n.igreja)).map((n) => n.igreja);
  const salvos = manter.length ? await db.from("vinculos").upsert(manter, { onConflict: "pessoa_id,igreja_id" }) : { error: null };
  const tirados = tirar.length ? await db.from("vinculos").delete().eq("pessoa_id", p.id).in("igreja_id", tirar) : { error: null };
  if (salvos.error || tirados.error) return { ok: false, erro: "Os dados foram salvos, mas o vínculo com a igreja não. Tente de novo." };
  if (!id) redirect(`/painel/pessoas/${p.id}`);
  refresh();
  return { ok: true };
}
