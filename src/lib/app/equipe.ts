import "server-only";
import { cache } from "react";
import type { Usuario } from "@/lib/auth";
import { celulasLideradas, estruturasDe, filtroCelulas } from "@/lib/celulas/acesso";
import { turmasQueEnsino } from "@/lib/escola/acesso";
import { ministeriosDoPainel } from "@/lib/ministerios/acesso";
import { igrejasCom } from "@/lib/permissoes";
import { supabaseAdmin } from "@/lib/supabase/admin";
import type { Alvo, Publico } from "@/modulos/comunicados/publicar";

/**
 * O que a pessoa conduz pelo app. Tudo da área Liderança (telas e ações) decide por aqui,
 * então o que aparece na lista é exatamente o que a ação aceita.
 */
export type TipoLideranca = "rede" | "celula" | "ministerio" | "turma";
export interface Grupo { tipo: TipoLideranca; id: string; nome: string; igrejaId: string; sobre?: string; lideres: { id: string; nome: string }[] }

const ativos = async <T,>(q: PromiseLike<{ data: T[] | null; error: unknown }>) => {
  const { data, error } = await q;
  if (error) throw error;
  return data ?? [];
};

/** Grupos onde a pessoa pode definir quem lidera. Rede pede celulas.editar; turma, escola.editar. */
export const gruposGeridos = cache(async (u: Usuario): Promise<Grupo[]> => {
  const db = supabaseAdmin();
  const filtro = await filtroCelulas(u, igrejasCom(u.permissoes, "celulas.editar"));
  const [redes, celulas, turmas, ministerios] = await Promise.all([
    ativos(db.from("estruturas").select("id, nome, igreja_id, nivel, pai:pai_id(nome), pessoas(id, nome)").in("igreja_id", igrejasCom(u.permissoes, "celulas.editar")).eq("ativa", true).order("nome")),
    filtro ? ativos(db.from("celulas").select("id, nome, igreja_id, estruturas(nome), celula_participantes(funcao, ate, pessoas(id, nome))").or(filtro).eq("status", "ativa").is("celula_participantes.ate", null).eq("celula_participantes.funcao", "lider").order("nome").limit(1000)) : [],
    ativos(db.from("escola_turmas").select("id, nome, igreja_id, escola_niveis(nome), professor:pessoas!escola_turmas_professor_id_fkey(id, nome)").in("igreja_id", igrejasCom(u.permissoes, "escola.editar")).eq("encerrada", false).order("nome")),
    ministeriosDoPainel(u, igrejasCom(u.permissoes, "ministerios.editar")),
  ]);
  const chefes = ministerios.length ? await ativos(db.from("ministerio_membros").select("ministerio_id, pessoas(id, nome)").in("ministerio_id", ministerios.map((m) => m.id)).eq("funcao", "lider").eq("status", "ativo")) : [];
  type P = { id: string; nome: string };
  const um = (p: unknown) => (p ? [p as P] : []);
  return [
    ...ministerios.map((m): Grupo => ({ tipo: "ministerio", id: m.id, nome: m.nome, igrejaId: m.igreja_id, lideres: chefes.filter((c) => c.ministerio_id === m.id).map((c) => c.pessoas as unknown as P) })),
    ...redes.map((r): Grupo => ({ tipo: "rede", id: r.id, nome: r.nome, igrejaId: r.igreja_id, sobre: (r.pai as unknown as { nome: string } | null)?.nome, lideres: um(r.pessoas) })),
    ...celulas.map((c): Grupo => ({ tipo: "celula", id: c.id, nome: c.nome, igrejaId: c.igreja_id, sobre: (c.estruturas as unknown as { nome: string } | null)?.nome, lideres: c.celula_participantes.map((p) => p.pessoas as unknown as P) })),
    ...turmas.map((t): Grupo => ({ tipo: "turma", id: t.id, nome: t.nome, igrejaId: t.igreja_id, sobre: (t.escola_niveis as unknown as { nome: string } | null)?.nome, lideres: um(t.professor) })),
  ];
});

export const grupoGerido = async (u: Usuario, tipo: string, id: string) => (await gruposGeridos(u)).find((g) => g.tipo === tipo && g.id === id) ?? null;

// ------------------------------------------------------------- avisos
export interface Destino { alvo: Alvo; id: string; igrejaId: string; nome: string; publicos: Publico[] }

/** Pra quem a pessoa pode mandar aviso. */
export const destinosDeAviso = cache(async (u: Usuario): Promise<Destino[]> => {
  const db = supabaseAdmin();
  const [redes, lidero, filtro, ensino, ministerios] = await Promise.all([
    estruturasDe(u.pessoaId), celulasLideradas(u.pessoaId), filtroCelulas(u, igrejasCom(u.permissoes, "celulas.editar")), turmasQueEnsino(u.pessoaId),
    ministeriosDoPainel(u, igrejasCom(u.permissoes, "ministerios.editar")),
  ]);
  const lista = (l: string[]) => `(${l.join(",")})`;
  const celulas = [filtro, lidero.length ? `id.in.${lista(lidero)}` : null].filter(Boolean).join(",");
  const [ig, re, ce, ev, tu] = await Promise.all([
    ativos(db.from("igrejas").select("id, nome").in("id", igrejasCom(u.permissoes, "pessoas.avisar")).eq("ativa", true).order("nome")),
    ativos(db.from("estruturas").select("id, nome, igreja_id").or(`id.in.${lista(redes)},igreja_id.in.${lista(igrejasCom(u.permissoes, "celulas.editar"))}`).eq("ativa", true).order("nome")),
    celulas ? ativos(db.from("celulas").select("id, nome, igreja_id").or(celulas).eq("status", "ativa").order("nome").limit(1000)) : [],
    ativos(db.from("eventos").select("id, nome, igreja_id, tem_inscricao").in("igreja_id", igrejasCom(u.permissoes, "eventos.editar")).eq("status", "publicado").or(`fim.is.null,fim.gte.${new Date(Date.now() - 7 * 864e5).toISOString()}`).order("inicio")),
    ativos(db.from("escola_turmas").select("id, nome, igreja_id").or(`id.in.${lista(ensino)},igreja_id.in.${lista(igrejasCom(u.permissoes, "escola.editar"))}`).eq("encerrada", false).order("nome")),
  ]);
  const de = (alvo: Alvo, publicos: Publico[]) => (x: { id: string; nome: string; igreja_id: string }): Destino => ({ alvo, id: x.id, igrejaId: x.igreja_id, nome: x.nome, publicos });
  return [
    ...ig.map((i): Destino => ({ alvo: "igreja", id: i.id, igrejaId: i.id, nome: i.nome, publicos: ["todos", "lideres"] })),
    ...ev.filter((e) => e.tem_inscricao).map(de("evento", ["todos", "confirmados", "pendentes"])),
    ...ministerios.map(de("ministerio", ["todos", "lideres"])),
    ...re.map(de("rede", ["todos", "lideres"])),
    ...ce.map(de("celula", ["todos"])),
    ...tu.map(de("turma", ["todos"])),
  ];
});

// ------------------------------------------------------------- pedidos
/** Filtro do PostgREST com os pedidos que a pessoa pode ler e responder. null = nenhum. */
const filtroPedidos = cache(async (u: Usuario) => {
  const db = supabaseAdmin();
  const [ministerios, { data: lidero }] = await Promise.all([
    ministeriosDoPainel(u, igrejasCom(u.permissoes, "ministerios.editar")),
    // Só o líder de fato: anfitrião e líder em treinamento não leem pedido de oração
    db.from("celula_participantes").select("celula_id").eq("pessoa_id", u.pessoaId).eq("funcao", "lider").is("ate", null),
  ]);
  const { data: gente } = lidero?.length ? await db.from("celula_participantes").select("pessoa_id").in("celula_id", lidero.map((l) => l.celula_id)).is("ate", null) : { data: [] };
  const cuido = igrejasCom(u.permissoes, "pessoas.cuidar");
  const edito = igrejasCom(u.permissoes, "pessoas.editar");
  return [
    cuido.length && `and(tipo.in.(oracao,conversa,batismo,visita),igreja_id.in.(${cuido}))`,
    edito.length && `and(tipo.in.(conta,exclusao),igreja_id.in.(${edito}))`,
    ministerios.length && `and(tipo.eq.servir,ministerio_id.in.(${ministerios.map((m) => m.id)}))`,
    gente?.length && `and(com_lider.is.true,pessoa_id.in.(${gente.map((g) => g.pessoa_id)}))`,
  ].filter(Boolean).join(",") || null;
});

export interface Pedido {
  id: string; igreja_id: string; tipo: string; texto: string | null; status: string; resposta: string | null; created_at: string; updated_at: string; responsavel_id: string | null; ministerio_id: string | null;
  pessoa: { id: string; nome: string; telefone: string | null }; responsavel: { nome: string } | null; ministerio: { nome: string } | null; cadastro: { nome: string; telefone: string | null; celula_participantes: { ate: string | null; celulas: { nome: string } }[] } | null;
}
const COLUNAS = `id, igreja_id, tipo, texto, status, resposta, created_at, updated_at, responsavel_id, ministerio_id, pessoa:pessoas!solicitacoes_pessoa_id_fkey(id, nome, telefone),
  responsavel:pessoas!solicitacoes_responsavel_id_fkey(nome), ministerio:ministerios(nome), cadastro:pessoas!solicitacoes_cadastro_id_fkey(nome, telefone, celula_participantes(ate, celulas(nome)))`;

export async function pedidosDaEquipe(u: Usuario, estado: "abertos" | "fechados"): Promise<Pedido[]> {
  const filtro = await filtroPedidos(u);
  if (!filtro) return [];
  const q = supabaseAdmin().from("solicitacoes").select(COLUNAS).or(filtro).neq("pessoa_id", u.pessoaId).limit(100);
  const data = await ativos(estado === "abertos" ? q.in("status", ["aberta", "em_andamento"]).order("created_at") : q.in("status", ["concluida", "recusada"]).order("updated_at", { ascending: false }));
  return data as unknown as Pedido[];
}

/** Um pedido ainda aberto, se a pessoa pode responder. */
export async function pedidoDaEquipe(u: Usuario, id: string): Promise<Pedido | null> {
  const filtro = await filtroPedidos(u);
  if (!filtro) return null;
  const { data } = await supabaseAdmin().from("solicitacoes").select(COLUNAS).or(filtro).eq("id", id).neq("pessoa_id", u.pessoaId).in("status", ["aberta", "em_andamento"]).maybeSingle();
  return data as unknown as Pedido | null;
}

/** Pedidos que ninguém pegou ainda, mais os que estão com ela. */
export const esperandoEquipe = cache(async (u: Usuario) => {
  const filtro = await filtroPedidos(u);
  if (!filtro) return 0;
  const { data } = await supabaseAdmin().from("solicitacoes").select("status, responsavel_id").or(filtro).neq("pessoa_id", u.pessoaId).in("status", ["aberta", "em_andamento"]).limit(1000);
  return (data ?? []).filter((s) => s.status === "aberta" || s.responsavel_id === u.pessoaId).length;
});

// ------------------------------------------------------------- entrada da área
export const alcanceEquipe = cache(async (u: Usuario) => {
  const [grupos, destinos, pedidos, { data: portaria }] = await Promise.all([
    gruposGeridos(u), destinosDeAviso(u), filtroPedidos(u),
    supabaseAdmin().from("eventos").select("id, nome, inicio, fim, cor, icone").in("igreja_id", igrejasCom(u.permissoes, "eventos.checkin")).eq("tem_inscricao", true).eq("status", "publicado").gte("fim", new Date().toISOString()).lte("inicio", new Date(Date.now() + 60 * 864e5).toISOString()).order("inicio").limit(3),
  ]);
  return { lideres: grupos.length > 0, avisar: destinos.length > 0, pedidos: !!pedidos, portaria: portaria ?? [], tem: !!(grupos.length || destinos.length || pedidos || portaria?.length) };
});
