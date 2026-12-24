import "server-only";
import type { Usuario } from "@/lib/auth";
import { estruturasDe, filtroCelulas, supervisionaCelula } from "@/lib/celulas/acesso";
import { lideraMinisterio } from "@/lib/ministerios/acesso";
import { igrejasCom, pode } from "@/lib/permissoes";
import { supabaseAdmin } from "@/lib/supabase/admin";

/* O caminho da pessoa entre evento, célula, escola e ministério. Regras em docs/ligacoes.md. */

/** Líder ou líder em treinamento da célula, ou supervisão dela. Anfitrião não. */
export async function cuidaDaCelula(u: Usuario, celulaId: string) {
  const { data, error } = await supabaseAdmin()
    .from("celula_participantes")
    .select("id")
    .eq("celula_id", celulaId)
    .eq("pessoa_id", u.pessoaId)
    .is("ate", null)
    .in("funcao", ["lider", "lider_treinamento"])
    .maybeSingle();
  if (error) throw error;
  return !!data || supervisionaCelula(u, celulaId);
}

type Jornada = {
  igreja_id: string; visitante_em: string | null; frequente_em: string | null; membro_em: string | null; membro: boolean; batizado: boolean;
  batizado_em: string | null; escola_em: string | null; cursando: boolean; concluiu_modulo_em: string | null; ministerio_em: string | null;
  celula_id: string | null; funcao: string | null;
};

/** Os cinco passos do desenho. A data pode faltar mesmo com o passo feito (cadastro antigo). */
function passos(j: Jornada) {
  return [
    { id: "visitante", nome: "Visitante", feito: true, em: j.visitante_em },
    { id: "frequente", nome: "Frequente", feito: !!j.frequente_em || j.membro, em: j.frequente_em },
    { id: "batizado", nome: "Batizado", feito: j.batizado, em: j.batizado_em },
    { id: "escola", nome: "Escola", feito: !!j.escola_em, em: j.escola_em },
    { id: "ministerio", nome: "Ministério", feito: !!j.ministerio_em, em: j.ministerio_em },
  ] as const;
}

export type Fato = { dia: string; tipo: string; titulo: string };

/**
 * Passos e linha do tempo de uma pessoa, por igreja que quem está logado pode ver:
 * a própria pessoa, quem cuida da célula dela ou quem tem pessoas.ver. null = não pode ver.
 */
export async function jornadaDaPessoa(u: Usuario, pessoaId: string) {
  const db = supabaseAdmin();
  const { data, error } = await db.from("pessoa_jornada").select("*").eq("pessoa_id", pessoaId);
  if (error) throw error;
  const visiveis: Jornada[] = [];
  for (const j of data as Jornada[]) {
    if (pessoaId === u.pessoaId || pode(u.permissoes, j.igreja_id, "pessoas.ver") || (j.celula_id && (await cuidaDaCelula(u, j.celula_id)))) visiveis.push(j);
  }
  if (!visiveis.length) return null;
  const { data: fatos, error: falhou } = await db.rpc("linha_do_tempo", { p_pessoa: pessoaId, p_igrejas: visiveis.map((j) => j.igreja_id) });
  if (falhou) throw falhou;
  return {
    igrejas: visiveis.map((j) => {
      const p = passos(j);
      return { igrejaId: j.igreja_id, celulaId: j.celula_id, passos: p, proximo: p.find((x) => !x.feito)?.id ?? null };
    }),
    linha: fatos as Fato[],
  };
}

/** Níveis de quem está logado. Somam: dá pra estar em vários. O nível 0 todo mundo tem. */
export async function niveisDe(pessoaId: string) {
  const [{ data, error }, estruturas] = await Promise.all([
    supabaseAdmin().from("pessoa_jornada").select("ministerio_em, cursando, funcao").eq("pessoa_id", pessoaId),
    estruturasDe(pessoaId),
  ]);
  if (error) throw error;
  return {
    ministerio: data.some((j) => j.ministerio_em),
    escola: data.some((j) => j.cursando),
    celulas: estruturas.length > 0 || data.some((j) => j.funcao === "lider" || j.funcao === "lider_treinamento"),
  };
}

export type MesDoFunil = {
  mes: string; visitantes: number; viraram_membro: number; foram_escola: number; servindo: number;
  novos_membros: number; novos_escola: number; novos_ministerio: number; batismos: number;
};

/** Funil das igrejas onde a pessoa vê todas as células, do mês atual pra trás. */
export async function funilDaIgreja(u: Usuario, meses = 6, igrejas?: string[]): Promise<MesDoFunil[]> {
  const minhas = igrejasCom(u.permissoes, ["celulas.ver", "celulas.editar"]).filter((id) => !igrejas || igrejas.includes(id));
  if (!minhas.length) return [];
  const { data, error } = await supabaseAdmin().rpc("funil_da_igreja", { p_igrejas: minhas, p_meses: Math.min(Math.max(meses, 1), 24) });
  if (error) throw error;
  return data;
}

export type NoRadar = {
  celula_id: string; nome: string; estrutura_id: string; membros: number; meta: number; prontos: number;
  situacao: "pronta" | "falta_lider" | "falta_gente" | "crescendo"; cor: "verde" | "amarelo" | "vermelho" | null;
  candidatos: { pessoa_id: string; nome: string; escola: "cursando" | "concluiu" | null; confirmado: boolean }[];
};

const ORDEM = { pronta: 0, falta_lider: 1, falta_gente: 2, crescendo: 3 };

/** Células que a pessoa enxerga no painel, das prontas pra multiplicar pras que ainda crescem. */
export async function radarDeMultiplicacao(u: Usuario, igrejas?: string[]): Promise<NoRadar[]> {
  const filtro = await filtroCelulas(u, igrejas);
  if (!filtro) return [];
  const { data, error } = await supabaseAdmin().from("celulas_radar").select("celula_id, nome, estrutura_id, membros, meta, prontos, situacao, cor, candidatos").or(filtro);
  if (error) throw error;
  return (data as NoRadar[]).sort((a, b) => ORDEM[a.situacao] - ORDEM[b.situacao] || b.membros / b.meta - a.membros / a.meta || a.nome.localeCompare(b.nome));
}

export type SemCelula = {
  pessoa_id: string; nome: string; telefone: string | null; idade: number | null; sexo: string | null; bairro: string | null;
  vinculo: "visitante" | "frequentador" | "membro" | null; compareceu: boolean; acompanhamento_id: string | null; situacao: string | null; celula_id: string | null; celula: string | null;
};

/** Quem veio ao evento e não tem célula. null = sem permissão. */
export async function filaDoEvento(u: Usuario, eventoId: string): Promise<SemCelula[] | null> {
  const db = supabaseAdmin();
  const { data: e } = await db.from("eventos").select("igreja_id").eq("id", eventoId).maybeSingle();
  if (!e || !pode(u.permissoes, e.igreja_id, "pessoas.cuidar")) return null;
  const { data, error } = await db.rpc("fila_do_evento", { p_evento: eventoId });
  if (error) throw error;
  return data;
}

export type Sugestao = { celula_id: string; nome: string; dia_semana: number; horario: string; bairro: string | null; membros: number; perto: boolean; tem_lugar: boolean };

/** Células do perfil da pessoa, as do bairro primeiro. */
export async function sugerirCelulas(u: Usuario, pessoaId: string, igrejaId: string, bairro?: string): Promise<Sugestao[]> {
  if (!pode(u.permissoes, igrejaId, "pessoas.cuidar")) return [];
  const { data, error } = await supabaseAdmin().rpc("sugerir_celulas", { p_pessoa: pessoaId, p_igreja: igrejaId, p_bairro: bairro ?? null });
  if (error) throw error;
  return data;
}

const INDICACAO = "id, motivo, resposta, status, created_at, pessoa:pessoas!indicacoes_pessoa_id_fkey(id, nome, telefone), indicou:pessoas!indicacoes_indicado_por_fkey(nome), celulas(nome), escolas(id, nome), ministerios(id, nome)";
export type Indicacao = {
  id: string; motivo: string | null; resposta: string | null; status: "aberta" | "aceita" | "recusada"; created_at: string;
  pessoa: { id: string; nome: string; telefone: string | null }; indicou: { nome: string } | null; celulas: { nome: string } | null;
  escolas: { id: string; nome: string } | null; ministerios: { id: string; nome: string } | null;
};

/** Indicações esperando resposta: de um ministério ou das escolas de uma igreja. */
export async function indicacoesAbertas(u: Usuario, onde: { ministerioId: string } | { igrejaId: string }): Promise<Indicacao[]> {
  const q = supabaseAdmin().from("indicacoes").select(INDICACAO).eq("status", "aberta").order("created_at");
  if ("ministerioId" in onde) {
    if (!(await lideraMinisterio(u.pessoaId, onde.ministerioId))) return [];
    q.eq("ministerio_id", onde.ministerioId);
  } else {
    if (!pode(u.permissoes, onde.igrejaId, "escola.editar")) return [];
    q.eq("igreja_id", onde.igrejaId).not("escola_id", "is", null);
  }
  const { data, error } = await q;
  if (error) throw error;
  return data as unknown as Indicacao[];
}

/** Pra tela do líder: o que ele já indicou e pra onde pode indicar. null = não cuida da célula. */
export async function indicacoesDaCelula(u: Usuario, celulaId: string) {
  if (!(await cuidaDaCelula(u, celulaId))) return null;
  const db = supabaseAdmin();
  const { data: c, error } = await db.from("celulas").select("igreja_id").eq("id", celulaId).single();
  if (error) throw error;
  const [feitas, escolas, ministerios] = await Promise.all([
    db.from("indicacoes").select(INDICACAO).eq("celula_id", celulaId).order("created_at", { ascending: false }).limit(50),
    db.from("escolas").select("id, nome").eq("igreja_id", c.igreja_id).eq("ativa", true).order("ordem"),
    db.from("ministerios").select("id, nome").eq("igreja_id", c.igreja_id).eq("ativo", true).order("nome"),
  ]);
  const falha = feitas.error ?? escolas.error ?? ministerios.error;
  if (falha) throw falha;
  return { feitas: feitas.data as unknown as Indicacao[], escolas: escolas.data!, ministerios: ministerios.data! };
}
