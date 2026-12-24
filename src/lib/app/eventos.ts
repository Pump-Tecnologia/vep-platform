import "server-only";
import { cache } from "react";
import { dependentes, minhasIgrejas } from "@/lib/app/membro";
import { refIdade } from "@/lib/datas";
import { supabaseAdmin } from "@/lib/supabase/admin";

export interface EventoApp {
  id: string; igreja_id: string; slug: string; nome: string; descricao: string | null; local: string | null; status: string; capa_url: string | null;
  tem_onibus: boolean; tem_hospedagem: boolean; alojamentos: ("quarto" | "barraca")[]; max_parcelas: number; idade_maioridade: number; exige_autorizacao_menor: boolean;
  /** null = data ainda não definida no painel. As duas juntas. */
  inicio: string | null; fim: string | null;
  /** Vêm da central do evento no painel. */
  cor?: string | null; icone?: string | null; alcance?: "igreja" | "organizacao"; tem_inscricao?: boolean;
}

export interface Ingresso {
  id: string; codigo: string; status: "pendente" | "confirmada"; pessoa_id: string; nome: string; tipo: string; pedido_id: string; evento_id: string; valor_centavos: number;
  /** O lugar definido pela equipe. */
  quarto: { nome: string; bloco: string | null; tipo: "quarto" | "barraca" } | null;
  lote: string | null;
  /** O que a pessoa escolheu na inscrição. */
  alojamento: "quarto" | "barraca" | null;
  onibus: { nome: string; saida_em: string | null; local: string } | null;
  menorSemAutorizacao: boolean; entrou: boolean;
}

const limpos = (e: unknown) => e as EventoApp;

/** Ingressos da pessoa: os dela, os dos filhos e os que ela comprou. */
export const meusIngressos = cache(async (pessoaId: string, eventoId?: string): Promise<Ingresso[]> => {
  const db = supabaseAdmin();
  const ids = [pessoaId, ...(await dependentes(pessoaId)).map((d) => d.id)];
  const COLUNAS = `id, codigo, status, alojamento, valor_centavos, pessoa_id, pedido_id, evento_id, pessoas(nome, data_nascimento), tipos_ingresso(nome), lotes(nome), quartos(nome, bloco, tipo), onibus(nome, saida_em, local_saida, cidade_saida),
    eventos(inicio, idade_maioridade, exige_autorizacao_menor), autorizacoes_menor(inscricao_id), checkins(ponto), pedidos!inner(comprador_id)`;
  const base = () => {
    const q = db.from("inscricoes").select(COLUNAS).neq("status", "cancelada");
    return eventoId ? q.eq("evento_id", eventoId) : q;
  };
  const [a, b] = await Promise.all([base().in("pessoa_id", ids), base().eq("pedidos.comprador_id", pessoaId)]);
  type L = {
    id: string; codigo: string; status: "pendente" | "confirmada"; pessoa_id: string; pedido_id: string; evento_id: string; valor_centavos: number; pessoas: { nome: string; data_nascimento: string | null }; tipos_ingresso: { nome: string }; lotes: { nome: string } | null;
    alojamento: Ingresso["alojamento"]; quartos: Ingresso["quarto"]; onibus: { nome: string; saida_em: string | null; local_saida: string | null; cidade_saida: string } | null;
    eventos: { inicio: string | null; idade_maioridade: number; exige_autorizacao_menor: boolean }; autorizacoes_menor: unknown; checkins: { ponto: string }[];
  };
  const linhas = new Map(([...(a.data ?? []), ...(b.data ?? [])] as unknown as L[]).map((i) => [i.id, i]));
  return [...linhas.values()].map((i) => {
    const maioridade = i.pessoas.data_nascimento ? new Date(`${i.pessoas.data_nascimento}T12:00:00Z`) : null;
    maioridade?.setUTCFullYear(maioridade.getUTCFullYear() + i.eventos.idade_maioridade);
    const temAutorizacao = Array.isArray(i.autorizacoes_menor) ? i.autorizacoes_menor.length > 0 : !!i.autorizacoes_menor;
    return {
      id: i.id, codigo: i.codigo, status: i.status, pessoa_id: i.pessoa_id, nome: i.pessoas.nome, tipo: i.tipos_ingresso.nome, pedido_id: i.pedido_id, evento_id: i.evento_id, valor_centavos: i.valor_centavos,
      lote: i.lotes?.nome ?? null, quarto: i.quartos, alojamento: i.alojamento, onibus: i.onibus && { nome: i.onibus.nome, saida_em: i.onibus.saida_em, local: i.onibus.local_saida ?? i.onibus.cidade_saida },
      menorSemAutorizacao: i.eventos.exige_autorizacao_menor && !!maioridade && maioridade > refIdade(i.eventos.inicio) && !temAutorizacao,
      entrou: i.checkins.some((c) => c.ponto === "chegada"),
    };
  }).sort((x, y) => Number(y.pessoa_id === pessoaId) - Number(x.pessoa_id === pessoaId) || x.nome.localeCompare(y.nome));
});

/** Eventos no app: os publicados da igreja, os da organização inteira (Fire) e os que a pessoa já tem ingresso. */
export const eventosDoApp = cache(async (pessoaId: string) => {
  const db = supabaseAdmin();
  const [igrejas, ingressos] = await Promise.all([minhasIgrejas(pessoaId), meusIngressos(pessoaId)]);
  const orgs = [...new Set(igrejas.map((i) => i.organizacao_id))];
  const [{ data: publicados }, { data: comprados }] = await Promise.all([
    db.from("eventos").select("*, igrejas!inner(organizacao_id)").in("igrejas.organizacao_id", orgs).eq("status", "publicado").or(`fim.is.null,fim.gte.${new Date().toISOString()}`),
    db.from("eventos").select("*").in("id", [...new Set(ingressos.map((i) => i.evento_id))]).in("status", ["publicado", "encerrado"]),
  ]);
  const minhas = new Set(igrejas.map((i) => i.id));
  const visiveis = (publicados ?? []).map(limpos).filter((e) => minhas.has(e.igreja_id) || e.alcance === "organizacao");
  const todos = new Map([...visiveis, ...(comprados ?? []).map(limpos)].map((e) => [e.id, e]));
  return [...todos.values()].sort((a, b) => (a.inicio ?? "9").localeCompare(b.inicio ?? "9")).map((e) => ({ ...e, ingressos: ingressos.filter((i) => i.evento_id === e.id) }));
});

/** Um evento, se a pessoa pode ver no app. */
export async function eventoDoApp(pessoaId: string, id: string) {
  return (await eventosDoApp(pessoaId)).find((e) => e.id === id) ?? null;
}

export interface ItemPrograma { id: string; inicio: string; fim: string | null; titulo: string; descricao: string | null; local: string | null; conduz: string | null; tipo: "programacao" | "refeicao" | "transporte" }
export interface Informacao { id: string; tipo: "util" | "levar" | "regra" | "contato" | "arquivo"; titulo: string; texto: string | null; telefone: string | null; url: string | null }

/** Só o que é pra participante: so_equipe nunca sai daqui. */
export const programaDoEvento = cache(async (eventoId: string) => {
  const db = supabaseAdmin();
  const [{ data: programa }, { data: infos }] = await Promise.all([
    db.from("evento_programacao").select("id, inicio, fim, titulo, descricao, local, conduz, tipo").eq("evento_id", eventoId).eq("so_equipe", false).order("inicio"),
    db.from("evento_informacoes").select("id, tipo, titulo, texto, telefone, url").eq("evento_id", eventoId).eq("so_equipe", false).order("ordem").order("titulo"),
  ]);
  return { programa: (programa ?? []) as ItemPrograma[], infos: (infos ?? []) as Informacao[] };
});

/**
 * Evento em que o app da pessoa está agora, ou null pro app normal. A regra mora no banco (modo_evento_de):
 * vale a escolha dela; sem escolha, entra sozinho 24h antes, só pra quem tem o próprio ingresso.
 */
export const modoEvento = cache(async (pessoaId: string): Promise<{ eventoId: string; escolhido: boolean } | null> => {
  const { data, error } = await supabaseAdmin().rpc("modo_evento_de", { p_pessoa: pessoaId });
  if (error) throw error;
  const m = (data as { evento_id: string; escolhido: boolean }[])[0];
  return m ? { eventoId: m.evento_id, escolhido: m.escolhido } : null;
});

export interface Lote {
  id: string; nome: string; inicio: string; fim: string; situacao: "atual" | "futuro" | "esgotado" | "encerrado";
  precos: { tipo_id: string; nome: string; idade_min: number | null; idade_max: number | null; valor_centavos: number }[];
}

/** Tudo que dá pra saber antes de comprar: lotes e preços, alojamento, cidades de saída, cronograma e infos. Público. */
export const antesDeComprar = cache(async (slug: string) => {
  const db = supabaseAdmin();
  const { data: e, error } = await db
    .from("eventos")
    .select("id, nome, local, inicio, fim, max_parcelas, tem_onibus, tem_hospedagem, alojamentos, tem_inscricao")
    .eq("slug", slug).eq("status", "publicado").maybeSingle();
  if (error) throw error;
  if (!e) return null;
  const [lotes, onibus, info] = await Promise.all([
    db.rpc("lotes_do_evento", { p_evento: e.id }),
    e.tem_onibus ? db.from("onibus").select("cidade_saida").eq("evento_id", e.id).order("cidade_saida") : { data: [], error: null },
    programaDoEvento(e.id),
  ]);
  const falha = lotes.error ?? onibus.error;
  if (falha) throw falha;
  const { tem_onibus, tem_hospedagem, alojamentos, ...evento } = e;
  return {
    evento,
    alojamentos: tem_hospedagem ? (alojamentos as EventoApp["alojamentos"]) : [],
    transporte: tem_onibus,
    saidas: [...new Set(onibus.data!.map((o) => o.cidade_saida))],
    // o app não mostra quantas vagas restam: o número nem sai do servidor
    lotes: ((e.tem_inscricao ? lotes.data : []) as (Lote & { restam: number | null })[]).map(({ id, nome, inicio, fim, situacao, precos }): Lote => ({ id, nome, inicio, fim, situacao, precos })),
    ...info,
  };
});
