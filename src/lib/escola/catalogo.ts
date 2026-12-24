import "server-only";
import { supabaseAdmin } from "@/lib/supabase/admin";

/*
 * Leituras da gestão e do professor. Quem chama já conferiu o acesso:
 * conteúdo é de quem tem escola.editar, turma é `ensinaTurma`.
 */

export type Modulo = {
  id: string; nome: string; descricao: string | null; ordem: number; ativo: boolean; total_aulas: number | null; frequencia_min: number;
  nota_min: number | null; aprovacao: "automatica" | "manual"; pre_requisito_id: string | null; livro: string | null;
  turmas: { id: string; nome: string; inicio: string; encerrada: boolean }[];
};
export type Escola = { id: string; igreja_id: string; nome: string; descricao: string | null; forma_lider: boolean; ativa: boolean; modulos: Modulo[] };

/** Escola > Módulo > Turma, com as turmas abertas primeiro. */
export async function catalogoDeEscolas(igrejas: string[]): Promise<Escola[]> {
  const { data, error } = await supabaseAdmin()
    .from("escolas")
    .select(
      "id, igreja_id, nome, descricao, forma_lider, ativa, modulos:escola_niveis(id, nome, descricao, ordem, ativo, total_aulas, frequencia_min, nota_min, aprovacao, pre_requisito_id, livro, turmas:escola_turmas(id, nome, inicio, encerrada))",
    )
    .in("igreja_id", igrejas)
    .order("ordem");
  if (error) throw error;
  const escolas = data as unknown as Escola[];
  for (const e of escolas) {
    e.modulos.sort((a, b) => a.ordem - b.ordem);
    for (const m of e.modulos) m.turmas.sort((a, b) => Number(a.encerrada) - Number(b.encerrada) || b.inicio.localeCompare(a.inicio));
  }
  return escolas;
}

/** Tudo que o módulo tem. Traz o gabarito: só pra gestão e professor. */
export async function conteudoDoModulo(nivelId: string) {
  const db = supabaseAdmin();
  const [aulas, materiais, atividades, produtos] = await Promise.all([
    db.from("escola_conteudos").select("id, numero, titulo, resumo").eq("nivel_id", nivelId).order("numero"),
    db.from("escola_materiais").select("id, aula_numero, turma_id, tipo, titulo, url").eq("nivel_id", nivelId).order("ordem").order("created_at"),
    db.from("escola_atividades")
      .select("id, tipo, titulo, instrucoes, peso, nota_corte, obrigatoria, aceita_atraso, aula_numero, prazo_dias, escola_questoes(id, ordem, tipo, enunciado, opcoes, correta, valor)")
      .eq("nivel_id", nivelId).eq("ativa", true).order("aula_numero", { nullsFirst: false }).order("ordem", { referencedTable: "escola_questoes" }),
    db.from("escola_nivel_produtos").select("obrigatorio, produtos(id, nome, foto_url, ativo)").eq("nivel_id", nivelId).order("ordem"),
  ]);
  const falha = aulas.error ?? materiais.error ?? atividades.error ?? produtos.error;
  if (falha) throw falha;
  return { aulas: aulas.data!, materiais: materiais.data!, atividades: atividades.data!, produtos: produtos.data! };
}

export type LinhaDoDiario = {
  matricula_id: string; pessoa_id: string; status: "pendente" | "ativa" | "aprovada" | "reprovada" | "desistente"; encerrada: boolean;
  aulas: number; aulas_dadas: number; presencas: number; faltas: number; frequencia_pct: number | null; obrigatorias: number; entregues: number;
  a_corrigir: number; atrasadas: number; media: number | null; progresso_pct: number | null; falta: string[];
};
const DIARIO =
  "matricula_id, pessoa_id, status, encerrada, aulas, aulas_dadas, presencas, faltas, frequencia_pct, obrigatorias, entregues, a_corrigir, atrasadas, media, progresso_pct, falta";

/** Diário de classe: aulas, atividades, alunos e o que falta pra encerrar. */
export async function diarioDaTurma(turmaId: string) {
  const db = supabaseAdmin();
  const [aulas, atividades, alunos, fila, pendencias] = await Promise.all([
    db.from("escola_aulas").select("id, numero, inicio, tema").eq("turma_id", turmaId).order("numero"),
    db.from("escola_atividades_turma").select("atividade_id, tipo, titulo, obrigatoria, nota_corte, libera_em, prazo_em, marcada").eq("turma_id", turmaId).order("libera_em", { nullsFirst: false }),
    db.from("escola_diario").select(DIARIO).eq("turma_id", turmaId),
    db.from("escola_entregas").select("id, atividade_id, matricula_id, enviada_em, atrasada").eq("turma_id", turmaId).eq("status", "enviada").order("enviada_em"),
    db.rpc("pendencias_turma", { p_turma: turmaId }),
  ]);
  const falha = aulas.error ?? atividades.error ?? alunos.error ?? fila.error ?? pendencias.error;
  if (falha) throw falha;
  const linhas = alunos.data as unknown as LinhaDoDiario[];
  const { data: pessoas, error } = await db.from("pessoas").select("id, nome, telefone").in("id", linhas.map((l) => l.pessoa_id));
  if (error) throw error;
  const quem = new Map(pessoas.map((p) => [p.id, p]));
  return {
    aulas: aulas.data!,
    atividades: atividades.data!,
    alunos: linhas.map((l) => ({ ...l, nome: quem.get(l.pessoa_id)?.nome ?? "", telefone: quem.get(l.pessoa_id)?.telefone ?? null })).sort((a, b) => a.nome.localeCompare(b.nome)),
    paraCorrigir: fila.data!,
    pendencias: (pendencias.data ?? []) as string[],
  };
}

/** Entrega aberta pra correção, com o gabarito. */
export async function entregaParaCorrigir(entregaId: string) {
  const { data, error } = await supabaseAdmin()
    .from("escola_entregas")
    .select("id, turma_id, status, texto, arquivo_url, enviada_em, atrasada, nota, comentario, escola_matriculas(pessoas!escola_matriculas_pessoa_id_fkey(nome)), escola_respostas(opcao, texto, arquivo_url, pontos, escola_questoes(id, ordem, tipo, enunciado, opcoes, correta, valor))")
    .eq("id", entregaId)
    .maybeSingle();
  if (error) throw error;
  return data;
}

/** Quem concluiu a escola e espera a confirmação do supervisor ou pastor. */
export async function prontosPraLiderar(igrejas: string[]) {
  const { data, error } = await supabaseAdmin()
    .from("escola_formados")
    .select("escola_id, pessoa_id, concluida_em, situacao, observacao, escolas!inner(nome, igreja_id), pessoas!escola_formados_pessoa_id_fkey(nome, telefone, celula_participantes(ate, funcao, celulas(id, nome)))")
    .in("escolas.igreja_id", igrejas)
    .is("pessoas.celula_participantes.ate", null)
    .order("concluida_em", { ascending: false });
  if (error) throw error;
  return data;
}
