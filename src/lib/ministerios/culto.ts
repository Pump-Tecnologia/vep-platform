import "server-only";
import type { Usuario } from "@/lib/auth";
import { inicioDoDia } from "@/lib/datas";
import { pode } from "@/lib/permissoes";
import { supabaseAdmin } from "@/lib/supabase/admin";

export type Culto = {
  id: string; igreja_id: string; tipo: "culto" | "evento"; titulo: string; inicio: string; fim: string; local: string | null; cancelado: boolean;
  paleta: string[]; roupa: string | null; referencias: string[];
};
export type ItemDoCulto = { id: string; ordem: number; titulo: string; duracao_min: number; conduz: string | null; comeca: string; notas: { ministerioId: string; texto: string }[] };

/**
 * tudo = quem tem ministerios.editar na igreja: remarca e cancela o culto de todos.
 * visual = liderança de um ministério que serve no culto: cuida da paleta, da ordem e das notas.
 * ver = quem serve na igreja.
 */
export async function alcanceNoCulto(u: Usuario, cultoId: string): Promise<{ culto: Culto; alcance: "tudo" | "visual" | "ver"; meus: string[]; lidero: string[] } | null> {
  const db = supabaseAdmin();
  const { data: culto, error } = await db.from("cultos").select("id, igreja_id, tipo, titulo, inicio, fim, local, cancelado, paleta, roupa, referencias").eq("id", cultoId).maybeSingle();
  if (error) throw error;
  if (!culto) return null;
  const [{ data: membro }, { data: servem }] = await Promise.all([
    db.from("ministerio_membros").select("ministerio_id, funcao, status, ministerios!inner(igreja_id)").eq("pessoa_id", u.pessoaId).neq("status", "saiu").eq("ministerios.igreja_id", culto.igreja_id),
    db.from("compromissos").select("ministerio_id").eq("culto_id", cultoId),
  ]);
  const meus = (membro ?? []).map((m) => m.ministerio_id);
  const lidero = (membro ?? []).filter((m) => m.status === "ativo" && m.funcao !== "membro").map((m) => m.ministerio_id);
  if (pode(u.permissoes, culto.igreja_id, "ministerios.editar")) return { culto, alcance: "tudo", meus, lidero };
  if (servem?.some((s) => lidero.includes(s.ministerio_id))) return { culto, alcance: "visual", meus, lidero };
  return meus.length || pode(u.permissoes, culto.igreja_id, "ministerios.ver") ? { culto, alcance: "ver", meus, lidero } : null;
}

/** Ordem do culto com a hora de cada bloco e as notas de cada equipe. */
export async function ordemDoCulto(cultoId: string): Promise<ItemDoCulto[]> {
  const db = supabaseAdmin();
  const { data: itens, error } = await db.from("culto_ordem").select("id, ordem, titulo, duracao_min, conduz, comeca").eq("culto_id", cultoId).order("ordem");
  if (error) throw error;
  if (!itens.length) return [];
  const { data: notas, error: falhou } = await db.from("culto_notas").select("item_id, ministerio_id, texto").in("item_id", itens.map((i) => i.id));
  if (falhou) throw falhou;
  return itens.map((i) => ({ ...i, notas: notas.filter((n) => n.item_id === i.id).map((n) => ({ ministerioId: n.ministerio_id, texto: n.texto })) }));
}

export type DiaDaAgenda = {
  id: string; cultoId: string | null; ministerioId: string; tipo: string; titulo: string; inicio: string; fim: string; local: string | null;
  publicada: boolean; paleta: string[]; ensaioPara: string | null; vagas: number;
  escala: { pessoaId: string; nome: string; funcao: string; status: string }[];
};

/**
 * O mês inteiro de um ou mais ministérios: quem serve em cada dia. "Minhas escalas" é filtrar por pessoaId.
 * Quem chama já conferiu o acesso; escala em rascunho só vai pra liderança (comRascunho).
 */
export async function agendaDoMes(ministerios: string[], mes: string, comRascunho = false): Promise<DiaDaAgenda[]> {
  if (!ministerios.length) return [];
  const [ano, m] = mes.split("-").map(Number);
  const proximo = m === 12 ? `${ano + 1}-01` : `${ano}-${String(m + 1).padStart(2, "0")}`;
  const db = supabaseAdmin();
  const [{ data, error }, { data: funcoes, error: falhou }] = await Promise.all([
    db
      .from("compromissos")
      .select("id, culto_id, ministerio_id, tipo, titulo, inicio, fim, local, escala_status, ensaio_para_id, cultos(paleta), escalas(status, pessoa_id, pessoas(nome), ministerio_funcoes(nome, ordem))")
      .in("ministerio_id", ministerios)
      .eq("cancelado", false)
      .gte("inicio", inicioDoDia(`${mes}-01`))
      .lt("inicio", inicioDoDia(`${proximo}-01`))
      .order("inicio"),
    db.from("ministerio_funcoes").select("ministerio_id, vagas_padrao").in("ministerio_id", ministerios).eq("ativa", true),
  ]);
  if (error) throw error;
  if (falhou) throw falhou;
  type E = { status: string; pessoa_id: string; pessoas: { nome: string }; ministerio_funcoes: { nome: string; ordem: number } };
  return data.map((c) => {
    const publicada = c.escala_status === "publicada";
    const escala = publicada || comRascunho ? (c.escalas as unknown as E[]).sort((a, b) => a.ministerio_funcoes.ordem - b.ministerio_funcoes.ordem) : [];
    const pedidas = c.tipo === "ensaio" ? 0 : funcoes.filter((f) => f.ministerio_id === c.ministerio_id).reduce((s, f) => s + f.vagas_padrao, 0);
    return {
      id: c.id, cultoId: c.culto_id, ministerioId: c.ministerio_id, tipo: c.tipo, titulo: c.titulo, inicio: c.inicio, fim: c.fim, local: c.local,
      publicada, paleta: (c.cultos as unknown as { paleta: string[] } | null)?.paleta ?? [], ensaioPara: c.ensaio_para_id,
      vagas: publicada || comRascunho ? Math.max(0, pedidas - escala.filter((e) => e.status !== "recusado").length) : 0,
      escala: escala.map((e) => ({ pessoaId: e.pessoa_id, nome: e.pessoas.nome, funcao: e.ministerio_funcoes.nome, status: e.status })),
    };
  });
}

/** Ensaios de um culto e quem já respondeu. Presença no ensaio não mexe na confirmação do culto. */
export async function ensaiosDo(compromissoId: string) {
  const { data, error } = await supabaseAdmin()
    .from("compromissos")
    .select("id, titulo, inicio, fim, local, ensaio_respostas(pessoa_id, vai, motivo)")
    .eq("ensaio_para_id", compromissoId)
    .eq("cancelado", false)
    .order("inicio");
  if (error) throw error;
  return data;
}
