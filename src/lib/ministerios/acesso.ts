import "server-only";
import { notFound } from "next/navigation";
import { exigirLogin, type Usuario } from "@/lib/auth";
import { igrejasCom, pode } from "@/lib/permissoes";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const UUID = /^[0-9a-f-]{36}$/i;

/** Líder/auxiliar ativo do ministério, ou perfil com ministerios.editar na igreja. */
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

const COLUNAS = "id, igreja_id, nome, cor, usa_repertorio, max_escalas_mes, dia_fechamento, permite_troca, controla_presenca";

async function carregar(id: string) {
  if (!UUID.test(id)) notFound();
  const { data: m } = await supabaseAdmin().from("ministerios").select(COLUNAS).eq("id", id).maybeSingle();
  if (!m) notFound();
  return m as Ministerio;
}

/** Ministério no APP: só pra quem participa dele. */
export async function ministerioDoApp(id: string) {
  const u = await exigirLogin();
  const m = await carregar(id);
  if (!(await participaMinisterio(u.pessoaId, id))) notFound();
  return { u, m };
}

/** Ministério no PAINEL: liderança dele ou perfil da igreja. soEdicao barra quem só tem leitura. */
export async function ministerioDoPainel(id: string, soEdicao = false) {
  const u = await exigirLogin();
  const m = await carregar(id);
  const edita = await lideraMinisterio(u.pessoaId, id);
  if (!edita && (soEdicao || !pode(u.permissoes, m.igreja_id, "ministerios.ver"))) notFound();
  return { u, m, edita };
}

/** Ministérios onde a pessoa serve (app). */
export async function meusMinisterios(pessoaId: string) {
  const { data } = await supabaseAdmin()
    .from("ministerio_membros")
    .select("status, ministerios(id, nome, cor, usa_repertorio)")
    .eq("pessoa_id", pessoaId)
    .neq("status", "saiu");
  return (data ?? [])
    .map((r) => r.ministerios as unknown as { id: string; nome: string; cor: string | null; usa_repertorio: boolean })
    .filter(Boolean)
    .sort((a, b) => a.nome.localeCompare(b.nome));
}

/** Ministérios que a pessoa administra no painel: os que lidera + os das igrejas do perfil. */
export async function ministeriosDoPainel(u: Usuario, igrejas = igrejasCom(u.permissoes, ["ministerios.ver", "ministerios.editar"])) {
  const db = supabaseAdmin();
  const { data: lidera } = await db
    .from("ministerio_membros")
    .select("ministerio_id")
    .eq("pessoa_id", u.pessoaId)
    .eq("status", "ativo")
    .in("funcao", ["lider", "auxiliar"]);
  const filtros = [
    lidera?.length ? `id.in.(${lidera.map((l) => l.ministerio_id).join(",")})` : null,
    igrejas.length ? `igreja_id.in.(${igrejas.join(",")})` : null,
  ].filter(Boolean);
  if (!filtros.length) return [];
  const { data } = await db.from("ministerios").select("id, nome, cor, usa_repertorio, max_escalas_mes, igreja_id, igrejas(nome)").eq("ativo", true).or(filtros.join(",")).order("nome");
  return (data ?? []).map((m) => ({ ...m, igreja: (m.igrejas as unknown as { nome: string }).nome }));
}

export const tipoRotulo: Record<string, string> = { culto: "Culto", ensaio: "Ensaio", evento: "Evento", outro: "Outro" };
export const statusRotulo: Record<string, string> = { pendente: "Pendente", confirmado: "Confirmado", recusado: "Recusou" };
