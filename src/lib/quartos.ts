import "server-only";
import { z } from "zod";
import { refIdade } from "@/lib/datas";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { idadeEm } from "@/lib/inscricao";
import { OperacaoError } from "@/lib/pedidos/operacao";

/**
 * Quartos do evento: cadastro, ocupação, distribuição automática e ajuste manual.
 * Capacidade e sexo do quarto são garantidos no banco (trigger validar_quarto).
 */

type Sexo = "M" | "F";
export type Alojamento = "quarto" | "barraca";

export interface Quarto {
  id: string;
  nome: string;
  tipo: Alojamento;
  capacidade: number;
  sexo: Sexo | null; // null = misto/família
  bloco: string | null;
  ordem: number;
  reservado_equipe: boolean;
  observacao: string | null;
}

export interface Hospede {
  inscricao_id: string;
  pedido_id: string;
  nome: string;
  sexo: Sexo | null;
  idade: number | null;
  status: "pendente" | "confirmada";
  tipo: string;
  quarto_id: string | null;
  /** O que escolheu na inscrição. null = não escolheu. */
  alojamento: Alojamento | null;
}

export async function ocupacaoDoEvento(eventoId: string) {
  const db = supabaseAdmin();
  const [{ data: evento }, { data: quartos }, hospedes] = await Promise.all([
    db.from("eventos").select("inicio").eq("id", eventoId).single(),
    db.from("quartos").select("id, nome, tipo, capacidade, sexo, bloco, ordem, reservado_equipe, observacao").eq("evento_id", eventoId).order("ordem").order("nome"),
    (async () => {
      const linhas: {
        id: string;
        pedido_id: string;
        status: Hospede["status"];
        quarto_id: string | null;
        alojamento: Alojamento | null;
        pessoas: { nome: string; sexo: Sexo | null; data_nascimento: string | null };
        tipos_ingresso: { nome: string };
      }[] = [];
      for (let de = 0; ; de += 1000) {
        const { data, error } = await db
          .from("inscricoes")
          .select("id, pedido_id, status, quarto_id, alojamento, pessoas(nome, sexo, data_nascimento), tipos_ingresso(nome)")
          .eq("evento_id", eventoId)
          .neq("status", "cancelada")
          .order("created_at")
          .range(de, de + 999);
        if (error) throw error;
        linhas.push(...(data as unknown as typeof linhas));
        if (data.length < 1000) break;
      }
      return linhas;
    })(),
  ]);
  const ref = refIdade(evento!.inicio);
  const lista: Hospede[] = hospedes.map((h) => ({
    inscricao_id: h.id,
    pedido_id: h.pedido_id,
    nome: h.pessoas.nome,
    sexo: h.pessoas.sexo,
    idade: h.pessoas.data_nascimento ? idadeEm(h.pessoas.data_nascimento, ref) : null,
    status: h.status,
    tipo: h.tipos_ingresso.nome,
    quarto_id: h.quarto_id,
    alojamento: h.alojamento,
  }));
  return {
    quartos: (quartos ?? []).map((q) => ({
      ...(q as Quarto),
      ocupantes: lista.filter((h) => h.quarto_id === q.id),
    })),
    sem_quarto: lista.filter((h) => !h.quarto_id),
  };
}

// ---------------------------------------------------------------------
// Cadastro
// ---------------------------------------------------------------------
export const quartosSchema = z.object({
  quartos: z
    .array(
      z.object({
        id: z.guid().optional(),
        nome: z.string().trim().min(1).max(60),
        /** Sem o campo, fica como está. */
        tipo: z.enum(["quarto", "barraca"]).optional(),
        capacidade: z.number().int().min(1).max(200),
        sexo: z.enum(["M", "F"]).nullable(),
        bloco: z.string().trim().max(60).nullish(),
        reservado_equipe: z.boolean().default(false),
        observacao: z.string().trim().max(300).nullish(),
      }),
    )
    .max(1000),
});

/** Substitui a lista de quartos do evento. Quarto com gente não some nem encolhe abaixo da ocupação. */
export async function salvarQuartos(eventoId: string, input: z.infer<typeof quartosSchema>) {
  const db = supabaseAdmin();
  const { quartos: atuais } = await ocupacaoDoEvento(eventoId);

  const nomes = new Set<string>();
  for (const q of input.quartos) {
    const k = q.nome.toLowerCase();
    if (nomes.has(k)) throw new OperacaoError(`Quarto "${q.nome}" repetido.`);
    nomes.add(k);
    if (q.id && !atuais.some((a) => a.id === q.id)) throw new OperacaoError("Quarto de outro evento.");
  }

  for (const a of atuais) {
    const novo = input.quartos.find((q) => q.id === a.id);
    if (!novo && a.ocupantes.length) throw new OperacaoError(`"${a.nome}" tem ${a.ocupantes.length} pessoa(s). Tire antes de excluir.`);
    if (novo && novo.capacidade < a.ocupantes.length) {
      throw new OperacaoError(`"${a.nome}" já tem ${a.ocupantes.length} pessoa(s): capacidade não pode ser ${novo.capacidade}.`);
    }
    if (novo && novo.sexo && a.ocupantes.some((o) => o.sexo !== novo.sexo)) {
      throw new OperacaoError(`"${a.nome}" tem ocupantes de outro sexo: esvazie antes de mudar.`);
    }
  }

  for (const q of input.quartos) {
    const a = atuais.find((x) => x.id === q.id);
    if (a && q.tipo && q.tipo !== a.tipo && a.ocupantes.length) throw new OperacaoError(`"${a.nome}" tem gente: esvazie antes de trocar entre quarto e barraca.`);
  }

  const remover = atuais.filter((a) => !input.quartos.some((q) => q.id === a.id)).map((a) => a.id);
  if (remover.length) {
    const { error } = await db.from("quartos").delete().in("id", remover);
    if (error) throw error;
  }
  for (const [ordem, q] of input.quartos.entries()) {
    const linha = {
      evento_id: eventoId,
      nome: q.nome,
      tipo: q.tipo,
      capacidade: q.capacidade,
      sexo: q.sexo,
      bloco: q.bloco ?? null,
      ordem,
      reservado_equipe: q.reservado_equipe,
      observacao: q.observacao ?? null,
    };
    const { error } = q.id ? await db.from("quartos").update(linha).eq("id", q.id) : await db.from("quartos").insert(linha);
    if (error) throw error;
  }
  return ocupacaoDoEvento(eventoId);
}

// ---------------------------------------------------------------------
// Distribuição automática
// ---------------------------------------------------------------------
export const distribuicaoSchema = z.object({
  aplicar: z.boolean().default(false), // false = só simula
  incluir_pendentes: z.boolean().default(false),
});

interface Grupo {
  pedido_id: string;
  membros: Hospede[];
  familia: boolean;
  sexo: Sexo | null;
  idade: number;
}

/**
 * Regras (palpite, a confirmar com a equipe):
 * - Família = mesmo pedido com sexos diferentes ou com menor: vai junta para quarto misto.
 * - Demais pessoas vão para quarto do mesmo sexo; quem veio no mesmo pedido fica junto.
 * - Ordena por idade e enche quarto a quarto, então idades parecidas ficam juntas.
 * - Quarto "reservado equipe" e quem já tem quarto não mexem.
 * - Quem escolheu barraca só vai pra barraca. Sem barraca cadastrada, leva a própria e não entra na conta.
 * - Sem sexo no cadastro ou sem vaga: fica na lista de não alocados com o motivo.
 */
export function planejarDistribuicao(
  quartos: (Quarto & { ocupantes: Hospede[] })[],
  candidatos: Hospede[],
  maioridade: number,
) {
  const planos = (["quarto", "barraca"] as const).map((tipo) => {
    const lugares = quartos.filter((q) => q.tipo === tipo);
    if (tipo === "barraca" && !lugares.length) return { alocacoes: [], nao_alocados: [] };
    return planejarTipo(lugares, candidatos.filter((c) => (c.alojamento ?? "quarto") === tipo), maioridade, tipo);
  });
  return { alocacoes: planos.flatMap((p) => p.alocacoes), nao_alocados: planos.flatMap((p) => p.nao_alocados) };
}

function planejarTipo(
  quartos: (Quarto & { ocupantes: Hospede[] })[],
  candidatos: Hospede[],
  maioridade: number,
  tipo: Alojamento,
) {
  const livres = new Map(quartos.filter((q) => !q.reservado_equipe).map((q) => [q.id, q.capacidade - q.ocupantes.length]));
  const alocacoes: { inscricao_id: string; quarto_id: string; nome: string; quarto: string }[] = [];
  const nao_alocados: { inscricao_id: string; nome: string; motivo: string }[] = [];

  const porPedido = new Map<string, Hospede[]>();
  for (const c of candidatos) porPedido.set(c.pedido_id, [...(porPedido.get(c.pedido_id) ?? []), c]);

  const grupos: Grupo[] = [];
  for (const [pedido_id, membros] of porPedido) {
    const sexos = new Set(membros.map((m) => m.sexo));
    const temMenor = membros.some((m) => m.idade != null && m.idade < maioridade);
    const familia = membros.length > 1 && (sexos.size > 1 || temMenor);
    if (familia) {
      grupos.push({ pedido_id, membros, familia, sexo: null, idade: Math.max(...membros.map((m) => m.idade ?? 0)) });
      continue;
    }
    for (const sexo of sexos) {
      const ms = membros.filter((m) => m.sexo === sexo);
      if (!sexo) {
        for (const m of ms) nao_alocados.push({ inscricao_id: m.inscricao_id, nome: m.nome, motivo: "Sem sexo no cadastro" });
        continue;
      }
      const idades = ms.map((m) => m.idade ?? 99);
      grupos.push({ pedido_id, membros: ms, familia: false, sexo, idade: idades.reduce((a, b) => a + b, 0) / idades.length });
    }
  }

  const colocar = (g: Grupo, aceitos: (Quarto & { ocupantes: Hospede[] })[]) => {
    const quarto = aceitos.find((q) => (livres.get(q.id) ?? 0) >= g.membros.length);
    if (!quarto) return false;
    livres.set(quarto.id, livres.get(quarto.id)! - g.membros.length);
    for (const m of g.membros) alocacoes.push({ inscricao_id: m.inscricao_id, quarto_id: quarto.id, nome: m.nome, quarto: quarto.nome });
    return true;
  };

  // Famílias primeiro (maiores antes), no menor quarto misto que caiba
  const mistos = quartos.filter((q) => !q.reservado_equipe && q.sexo === null);
  for (const g of grupos.filter((g) => g.familia).sort((a, b) => b.membros.length - a.membros.length)) {
    const ordem = [...mistos].sort((a, b) => (livres.get(a.id) ?? 0) - (livres.get(b.id) ?? 0));
    if (!colocar(g, ordem)) {
      for (const m of g.membros) {
        nao_alocados.push({ inscricao_id: m.inscricao_id, nome: m.nome, motivo: `Família de ${g.membros.length} sem ${tipo} ${tipo === "quarto" ? "misto" : "mista"} com vaga` });
      }
    }
  }

  for (const sexo of ["F", "M"] as const) {
    const doSexo = quartos.filter((q) => !q.reservado_equipe && q.sexo === sexo);
    for (const g of grupos.filter((g) => !g.familia && g.sexo === sexo).sort((a, b) => a.idade - b.idade)) {
      if (!colocar(g, doSexo)) {
        for (const m of g.membros) {
          nao_alocados.push({ inscricao_id: m.inscricao_id, nome: m.nome, motivo: `Sem vaga em ${tipo} ${sexo === "M" ? "masculin" : "feminin"}${tipo === "quarto" ? "o" : "a"}` });
        }
      }
    }
  }
  return { alocacoes, nao_alocados };
}

export async function distribuir(eventoId: string, input: z.infer<typeof distribuicaoSchema>) {
  const db = supabaseAdmin();
  const { data: evento } = await db.from("eventos").select("idade_maioridade").eq("id", eventoId).single();
  const { quartos, sem_quarto } = await ocupacaoDoEvento(eventoId);
  const candidatos = sem_quarto.filter((h) => h.status === "confirmada" || input.incluir_pendentes);
  const plano = planejarDistribuicao(quartos, candidatos, evento!.idade_maioridade);
  if (!input.aplicar) return { ...plano, aplicado: false };

  const erros = await aplicarAlocacoes(
    eventoId,
    plano.alocacoes.map((a) => ({ inscricao_id: a.inscricao_id, quarto_id: a.quarto_id })),
  );
  return { ...plano, aplicado: true, erros };
}

// ---------------------------------------------------------------------
// Ajuste manual
// ---------------------------------------------------------------------
export const alocacoesSchema = z.object({
  alocacoes: z
    .array(z.object({ inscricao_id: z.guid(), quarto_id: z.guid().nullable() }))
    .min(1)
    .max(1000),
});

/** Aplica uma a uma; devolve os erros (quarto cheio, sexo diferente...) sem parar as outras. */
export async function aplicarAlocacoes(eventoId: string, alocacoes: z.infer<typeof alocacoesSchema>["alocacoes"]) {
  const db = supabaseAdmin();
  const erros: { inscricao_id: string; erro: string }[] = [];
  // Quem sai do quarto primeiro, para liberar vaga para quem entra
  const ordenadas = [...alocacoes].sort((a, b) => (a.quarto_id === null ? -1 : 0) - (b.quarto_id === null ? -1 : 0));
  for (const a of ordenadas) {
    const { data, error } = await db
      .from("inscricoes")
      .update({ quarto_id: a.quarto_id })
      .eq("id", a.inscricao_id)
      .eq("evento_id", eventoId)
      .neq("status", "cancelada")
      .select("id");
    if (error) erros.push({ inscricao_id: a.inscricao_id, erro: error.code === "P0001" ? error.message : "Falha ao salvar" });
    else if (!data?.length) erros.push({ inscricao_id: a.inscricao_id, erro: "Inscrição não encontrada neste evento" });
  }
  return erros;
}
