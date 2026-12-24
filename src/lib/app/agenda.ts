import "server-only";
import { cache } from "react";
import { eventosDoApp } from "@/lib/app/eventos";
import { minhasIgrejas } from "@/lib/app/membro";
import { minhaCelula } from "@/lib/celulas/minha";
import { turmasQueEnsino } from "@/lib/escola/acesso";
import { supabaseAdmin } from "@/lib/supabase/admin";
import type { EspacoId } from "@/components/ui";

export interface ItemAgenda {
  chave: string; inicio: string; fim?: string | null; titulo: string; sobre?: string; area: EspacoId | "evento"; href?: string;
  /** Precisa responder (escala sem confirmação). */
  pendente?: boolean;
  /** Escala publicada: dá pra responder sem abrir. */
  escala?: { id: string; funcao: string };
  ministerioId?: string;
  /** Identidade do evento, da rede ou da escola. */
  cor?: string | null; imagem?: string | null;
  /** Dura mais de um dia: mostra o período, não a hora. */
  longo?: boolean;
}

interface Culto { titulo: string; inicio: string; fim: string | null; local: string | null }
/** Recepção marca 19h e Louvor 19h30 pro mesmo culto. Culto da manhã e da noite ficam separados. */
const mesmoCulto = (a: Culto, b: Culto) => a.titulo === b.titulo && Math.abs(Date.parse(a.inicio) - Date.parse(b.inicio)) < 2 * 36e5;

/** Um item por culto, no horário que mais ministérios usam. Empatou, vale o mais tarde: quem serve chega antes. */
function cultosUnicos(todos: Culto[]) {
  const grupos: Culto[][] = [];
  for (const c of todos) {
    const g = grupos.find((x) => mesmoCulto(x[0], c));
    if (g) g.push(c);
    else grupos.push([c]);
  }
  const vezes = (g: Culto[], c: Culto) => g.filter((x) => x.inicio === c.inicio).length;
  return grupos.map((g) => g.reduce((a, b) => (vezes(g, b) > vezes(g, a) || (vezes(g, b) === vezes(g, a) && b.inicio > a.inicio) ? b : a)));
}

/** Tudo que tem data pra pessoa, num lugar só: cultos, eventos, célula, escala, aula e discipulado. */
export const agendaDaPessoa = cache(async (pessoaId: string, dias = 45): Promise<ItemAgenda[]> => {
  const db = supabaseAdmin();
  const de = new Date(Date.now() - 2 * 36e5).toISOString();
  const ate = new Date(Date.now() + dias * 864e5).toISOString();
  const [igrejas, eventos, ensino, minha, { data: turmas }] = await Promise.all([
    minhasIgrejas(pessoaId), eventosDoApp(pessoaId), turmasQueEnsino(pessoaId),
    minhaCelula(pessoaId),
    db.from("escola_matriculas").select("turma_id").eq("pessoa_id", pessoaId).eq("status", "ativa"),
  ]);
  const minhasTurmas = [...new Set([...ensino, ...(turmas ?? []).map((t) => t.turma_id)])];
  const [{ data: compromissos }, { data: escalas }, { data: encontros }, { data: aulas }, { data: discipulado }] = await Promise.all([
    // Cultos vêm da agenda dos ministérios: o mesmo culto aparece em vários
    db.from("compromissos").select("titulo, inicio, fim, local, ministerios!inner(igreja_id)").in("ministerios.igreja_id", igrejas.map((i) => i.id)).eq("tipo", "culto").eq("cancelado", false).gte("inicio", de).lte("inicio", ate).order("inicio").limit(400),
    db.from("escalas").select("id, status, ministerio_funcoes(nome), compromissos!inner(id, ministerio_id, titulo, inicio, fim, local, tipo, escala_status, cancelado, ministerios(nome))")
      .eq("pessoa_id", pessoaId).neq("status", "recusado").eq("compromissos.escala_status", "publicada").eq("compromissos.cancelado", false).gte("compromissos.inicio", de).lte("compromissos.inicio", ate),
    minha ? db.from("encontros").select("id, inicio, local, estudos(titulo)").eq("celula_id", minha.celula.id).eq("status", "previsto").gte("inicio", de).lte("inicio", ate) : Promise.resolve({ data: [] }),
    minhasTurmas.length ? db.from("escola_aulas").select("id, inicio, tema, numero, turma_id, escola_turmas(nome, local, escola_niveis(escolas(cor, capa_url)))").in("turma_id", minhasTurmas).gte("inicio", de).lte("inicio", ate) : Promise.resolve({ data: [] }),
    db.from("discipulado_encontros").select("id, inicio, discipulados!inner(discipulador_id, discipulo_id, ate, discipulador:pessoas!discipulados_discipulador_id_fkey(nome), discipulo:pessoas!discipulados_discipulo_id_fkey(nome))")
      .or(`discipulador_id.eq.${pessoaId},discipulo_id.eq.${pessoaId}`, { referencedTable: "discipulados" }).eq("realizado", false).is("discipulados.ate", null).gte("inicio", de).lte("inicio", ate),
  ]);

  const itens: ItemAgenda[] = [];
  type E = { id: string; ministerio_id: string; titulo: string; inicio: string; fim: string | null; local: string | null; ministerios: { nome: string } };
  const sirvo: Culto[] = [];
  for (const e of escalas ?? []) {
    const c = e.compromissos as unknown as E;
    sirvo.push(c);
    itens.push({
      chave: `escala:${c.id}`, inicio: c.inicio, fim: c.fim, titulo: c.titulo, area: "ministerios", href: `/app/compromissos/${c.id}`, pendente: e.status === "pendente", ministerioId: c.ministerio_id,
      escala: { id: e.id, funcao: (e.ministerio_funcoes as unknown as { nome: string }).nome },
      sobre: `${(e.ministerio_funcoes as unknown as { nome: string }).nome}, ${c.ministerios.nome}`,
    });
  }
  for (const c of cultosUnicos(compromissos ?? [])) {
    if (sirvo.some((x) => mesmoCulto(x, c))) continue;
    itens.push({ chave: `culto:${c.titulo}|${c.inicio}`, inicio: c.inicio, fim: c.fim, titulo: c.titulo, sobre: c.local ?? undefined, area: "igreja" });
  }
  for (const e of eventos) {
    if (!e.inicio || !e.fim || e.inicio > ate || e.fim < de) continue;
    itens.push({ chave: `evento:${e.id}`, inicio: e.inicio, fim: e.fim, titulo: e.nome, sobre: e.local ?? undefined, area: "evento", cor: e.cor, href: `/app/eventos/${e.id}`, longo: Date.parse(e.fim) - Date.parse(e.inicio) > 20 * 36e5 });
  }
  for (const e of encontros ?? [])
    itens.push({ chave: `celula:${e.id}`, inicio: e.inicio, titulo: minha!.celula.nome, sobre: (e.estudos as unknown as { titulo: string } | null)?.titulo ?? e.local ?? minha!.celula.bairro ?? undefined, area: "celulas", href: "/app/celula", cor: minha!.rede?.cor, imagem: minha!.rede?.capa_url });
  for (const a of aulas ?? []) {
    const t = a.escola_turmas as unknown as { nome: string; local: string | null; escola_niveis: { escolas: { cor: string | null; capa_url: string | null } } };
    itens.push({ chave: `aula:${a.id}`, inicio: a.inicio, titulo: a.tema ?? `Aula ${a.numero}`, sobre: t.nome, area: "escola", href: ensino.includes(a.turma_id) ? `/app/escola/turma/${a.turma_id}?aula=${a.id}` : `/app/escola/curso/${a.turma_id}/aula/${a.id}`, cor: t.escola_niveis.escolas.cor, imagem: t.escola_niveis.escolas.capa_url });
  }
  for (const d of discipulado ?? []) {
    const x = d.discipulados as unknown as { discipulador_id: string; discipulador: { nome: string }; discipulo: { nome: string } };
    const eu = x.discipulador_id === pessoaId;
    itens.push({ chave: `discipulado:${d.id}`, inicio: d.inicio, titulo: "Discipulado", sobre: `Com ${eu ? x.discipulo.nome : x.discipulador.nome}`, area: "celulas", href: eu ? "/app/celula/discipulado" : undefined });
  }
  return itens.sort((a, b) => a.inicio.localeCompare(b.inicio));
});
