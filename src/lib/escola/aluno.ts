import "server-only";
import { vendaOnlineAtiva } from "@/lib/loja/catalogo";
import { supabaseAdmin } from "@/lib/supabase/admin";

/* Leituras do aluno, sempre pela pessoa logada. O gabarito nunca sai daqui. */

type Nivel = { id: string; nome: string; escolas: { nome: string; cor: string | null; capa_url: string | null } };
type Turma = { id: string; nome: string; local: string | null; online: boolean; encerrada: boolean; igreja_id: string; nivel_id: string; escola_niveis: Nivel };

/** "Escola de Células 1" dentro da Escola de Células vira "Módulo 1". */
const nomeDoModulo = (n: Nivel) => (n.nome.startsWith(n.escolas.nome) ? `Módulo ${n.nome.slice(n.escolas.nome.length).trim() || 1}` : n.nome);

async function minhaMatricula(pessoaId: string, turmaId: string) {
  const { data, error } = await supabaseAdmin().from("escola_matriculas").select("id, status").eq("turma_id", turmaId).eq("pessoa_id", pessoaId).neq("status", "desistente").maybeSingle();
  if (error) throw error;
  return data;
}

/** Onde a pessoa está em cada escola: progresso, próxima aula e o que tem prazo. */
export async function minhaEscola(pessoaId: string) {
  const db = supabaseAdmin();
  const { data: diario, error } = await db
    .from("escola_diario")
    .select("matricula_id, turma_id, status, encerrada, aulas, aulas_dadas, presencas, faltas, frequencia_pct, frequencia_min, obrigatorias, entregues, atrasadas, media, progresso_pct")
    .eq("pessoa_id", pessoaId)
    .neq("status", "desistente");
  if (error) throw error;
  if (!diario.length) return [];
  const turmas = diario.map((d) => d.turma_id);
  const agora = new Date().toISOString();
  const [t, a, at, e] = await Promise.all([
    db.from("escola_turmas").select("id, nome, local, online, encerrada, igreja_id, nivel_id, escola_niveis(id, nome, escolas(nome, cor, capa_url))").in("id", turmas),
    db.from("escola_aulas").select("id, turma_id, numero, inicio, tema").in("turma_id", turmas).gte("inicio", new Date(Date.now() - 2 * 36e5).toISOString()).order("inicio"),
    db.from("escola_atividades_turma").select("turma_id, atividade_id, tipo, titulo, obrigatoria, libera_em, prazo_em").in("turma_id", turmas).lte("libera_em", agora).order("prazo_em", { nullsFirst: false }),
    db.from("escola_entregas").select("atividade_id, matricula_id, status, nota").in("matricula_id", diario.map((d) => d.matricula_id)),
  ]);
  const falha = t.error ?? a.error ?? at.error ?? e.error;
  if (falha) throw falha;
  return diario.map((d) => {
    const turma = (t.data as unknown as Turma[]).find((x) => x.id === d.turma_id)!;
    const entrega = (id: string) => e.data!.find((x) => x.atividade_id === id && x.matricula_id === d.matricula_id);
    return {
      ...d,
      // fechou com aprovação manual e a decisão ainda não saiu
      aguardandoResultado: d.status === "ativa" && d.encerrada,
      escola: turma.escola_niveis.escolas.nome,
      cor: turma.escola_niveis.escolas.cor,
      capa_url: turma.escola_niveis.escolas.capa_url,
      modulo: nomeDoModulo(turma.escola_niveis),
      igrejaId: turma.igreja_id,
      nivelId: turma.nivel_id,
      turma: { nome: turma.nome, local: turma.local, online: turma.online },
      proximas: a.data!.filter((x) => x.turma_id === d.turma_id).slice(0, 3),
      atividades: at.data!.filter((x) => x.turma_id === d.turma_id).map((x) => ({ ...x, entrega: entrega(x.atividade_id) ?? null })),
    };
  });
}

/** Aulas da turma com título, materiais e a presença da pessoa. Material de aula futura já aparece. */
export async function aulasDoAluno(pessoaId: string, turmaId: string) {
  const m = await minhaMatricula(pessoaId, turmaId);
  if (!m) return null;
  const db = supabaseAdmin();
  const { data: turma, error } = await db.from("escola_turmas").select("nivel_id").eq("id", turmaId).single();
  if (error) throw error;
  const [aulas, conteudos, materiais, presencas] = await Promise.all([
    db.from("escola_aulas").select("id, numero, inicio, tema, escola_checkins(ate)").eq("turma_id", turmaId).order("numero"),
    db.from("escola_conteudos").select("numero, titulo, resumo").eq("nivel_id", turma.nivel_id),
    db.from("escola_materiais").select("id, aula_numero, tipo, titulo, url").eq("nivel_id", turma.nivel_id).or(`turma_id.is.null,turma_id.eq.${turmaId}`).order("ordem").order("created_at"),
    db.from("escola_presencas").select("aula_id, presente").eq("matricula_id", m.id),
  ]);
  const falha = aulas.error ?? conteudos.error ?? materiais.error ?? presencas.error;
  if (falha) throw falha;
  const agora = Date.now();
  return {
    doModulo: materiais.data!.filter((x) => x.aula_numero === null),
    aulas: aulas.data!.map((a) => {
      const c = conteudos.data!.find((x) => x.numero === a.numero);
      const checkin = a.escola_checkins as unknown as { ate: string } | null;
      return {
        id: a.id, numero: a.numero, inicio: a.inicio, titulo: a.tema ?? c?.titulo ?? `Aula ${a.numero}`, resumo: c?.resumo ?? null,
        materiais: materiais.data!.filter((x) => x.aula_numero === a.numero),
        presente: presencas.data!.find((p) => p.aula_id === a.id)?.presente ?? null,
        checkinAberto: !!checkin && new Date(checkin.ate).getTime() > agora,
      };
    }),
  };
}

/** Trabalho ou prova pra pessoa fazer, ou já com nota. null = não é dela ou ainda não liberou. */
export async function atividadeDoAluno(pessoaId: string, turmaId: string, atividadeId: string) {
  const m = await minhaMatricula(pessoaId, turmaId);
  if (!m) return null;
  const db = supabaseAdmin();
  const [atividade, questoes, entrega] = await Promise.all([
    db.from("escola_atividades_turma").select("atividade_id, tipo, titulo, instrucoes, nota_corte, aceita_atraso, libera_em, prazo_em").eq("turma_id", turmaId).eq("atividade_id", atividadeId).lte("libera_em", new Date().toISOString()).maybeSingle(),
    db.from("escola_questoes").select("id, tipo, enunciado, opcoes, valor").eq("atividade_id", atividadeId).order("ordem"),
    db.from("escola_entregas").select("id, status, texto, arquivo_url, enviada_em, atrasada, nota, comentario, escola_respostas(questao_id, opcao, texto, arquivo_url, pontos)").eq("matricula_id", m.id).eq("atividade_id", atividadeId).maybeSingle(),
  ]);
  const falha = atividade.error ?? questoes.error ?? entrega.error;
  if (falha) throw falha;
  if (!atividade.data) return null;
  const e = entrega.data;
  // antes da nota fechar, os pontos entregariam o gabarito das objetivas
  const respostas = e?.escola_respostas.map((r) => ({ ...r, pontos: e.status === "corrigida" ? r.pontos : null })) ?? [];
  return { ...atividade.data, matriculaId: m.id, questoes: questoes.data!, entrega: e ? { ...e, escola_respostas: respostas } : null };
}

export type MaterialDaLoja = {
  produto_id: string; nome: string; foto_url: string | null; obrigatorio: boolean; a_partir_de: number | null;
  /** tem = já tem; retirar = pago, buscar no balcão com o código; pagar = pedido em aberto. */
  situacao: "tem" | "retirar" | "pagar" | "disponivel" | "esgotado"; codigo_retirada: string | null;
};

/** "Materiais deste módulo". Sem venda online, o botão da tela é "retirar no balcão". */
export async function materiaisDaLoja(pessoaId: string, nivelId: string, igrejaId: string): Promise<{ vendaOnline: boolean; itens: MaterialDaLoja[] }> {
  const [{ data, error }, vendaOnline] = await Promise.all([
    supabaseAdmin().rpc("materiais_da_loja", { p_pessoa: pessoaId, p_nivel: nivelId }),
    vendaOnlineAtiva(igrejaId),
  ]);
  if (error) throw error;
  return { vendaOnline, itens: data as MaterialDaLoja[] };
}
