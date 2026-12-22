import "server-only";
import { redirect, notFound } from "next/navigation";
import { usuarioAtual } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const UUID = /^[0-9a-f-]{36}$/i;

/** Pessoa logada; manda pro login se não tiver sessão. */
export async function exigirPessoa() {
  const u = await usuarioAtual();
  if (!u) redirect("/login");
  return u;
}

/** Líder/auxiliar ativo do ministério ou admin da igreja. */
export async function lideraMinisterio(pessoaId: string, ministerioId: string) {
  if (!UUID.test(ministerioId)) return false;
  const { data } = await supabaseAdmin().rpc("lidera_ministerio", { p_pessoa: pessoaId, p_ministerio: ministerioId });
  return data === true;
}

export async function participaMinisterio(pessoaId: string, ministerioId: string) {
  if (!UUID.test(ministerioId)) return false;
  const { data } = await supabaseAdmin()
    .from("ministerio_membros")
    .select("status")
    .eq("ministerio_id", ministerioId)
    .eq("pessoa_id", pessoaId)
    .neq("status", "saiu")
    .maybeSingle();
  return !!data || (await lideraMinisterio(pessoaId, ministerioId));
}

export interface Ministerio {
  id: string;
  igreja_id: string;
  nome: string;
  cor: string | null;
  usa_repertorio: boolean;
  max_escalas_mes: number;
  dia_fechamento: number;
  permite_troca: boolean;
  controla_presenca: boolean;
}

/** Ministério para páginas: 404 se não existe ou se a pessoa não participa. */
export async function ministerioDaPagina(id: string, soLideranca = false) {
  const u = await exigirPessoa();
  if (!UUID.test(id)) notFound();
  const { data: m } = await supabaseAdmin()
    .from("ministerios")
    .select("id, igreja_id, nome, cor, usa_repertorio, max_escalas_mes, dia_fechamento, permite_troca, controla_presenca")
    .eq("id", id)
    .maybeSingle();
  if (!m) notFound();
  const lider = await lideraMinisterio(u.pessoaId, id);
  if (!lider && (soLideranca || !(await participaMinisterio(u.pessoaId, id)))) notFound();
  return { u, m: m as Ministerio, lider };
}

/** Ministérios onde a pessoa está, mais os que ela administra como admin da igreja. */
export async function meusMinisterios(pessoaId: string, igrejasAdmin: string[]) {
  const db = supabaseAdmin();
  const { data: membro } = await db
    .from("ministerio_membros")
    .select("funcao, status, ministerios(id, nome, cor, igreja_id)")
    .eq("pessoa_id", pessoaId)
    .neq("status", "saiu");
  const lista = new Map<string, { id: string; nome: string; cor: string | null; lider: boolean; status: string }>();
  for (const r of membro ?? []) {
    const m = r.ministerios as unknown as { id: string; nome: string; cor: string | null };
    if (!m) continue;
    lista.set(m.id, { ...m, lider: r.funcao !== "membro" && r.status === "ativo", status: r.status });
  }
  if (igrejasAdmin.length) {
    const { data: adm } = await db.from("ministerios").select("id, nome, cor").in("igreja_id", igrejasAdmin).eq("ativo", true);
    for (const m of adm ?? []) lista.set(m.id, { ...m, lider: true, status: lista.get(m.id)?.status ?? "admin" });
  }
  return [...lista.values()].sort((a, b) => a.nome.localeCompare(b.nome));
}

export const tipoRotulo: Record<string, string> = { culto: "Culto", ensaio: "Ensaio", evento: "Evento", outro: "Outro" };
export const statusRotulo: Record<string, string> = { pendente: "Pendente", confirmado: "Confirmado", recusado: "Recusou" };
