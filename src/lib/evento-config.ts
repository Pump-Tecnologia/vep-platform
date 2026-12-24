import "server-only";
import { z } from "zod";
import { ICONES_EVENTO } from "@/lib/evento-visual";
import { corIdentidade, imagemIdentidade } from "@/lib/identidade";
import { supabaseAdmin } from "@/lib/supabase/admin";

/**
 * Configuração completa de um evento, salva de uma vez pela tela de cadastro.
 * Itens com id são atualizados; sem id são criados; os que sumiram são apagados
 * (só se nenhuma inscrição usa).
 */

const centavos = z.number().int().min(0).max(100_000_00);
const dataHora = z.iso.datetime({ offset: true, error: "Confira as datas" });
const dataOpcional = z.preprocess((v) => v || null, dataHora.nullable());

export const configSchema = z
  .object({
    evento: z.object({
      igreja_id: z.guid(),
      nome: z.string().trim().min(3, "Dê um nome ao evento").max(120),
      slug: z
        .string()
        .trim()
        .min(3, "Dê um nome ao evento")
        .max(80)
        .regex(/^[a-z0-9-]+$/, "Use só letras minúsculas, números e hífen"),
      descricao: z.string().trim().max(4000).nullish(),
      local: z.string().trim().max(200).nullish(),
      /** As duas vazias = data ainda não definida. */
      inicio: dataOpcional,
      fim: dataOpcional,
      status: z.enum(["rascunho", "publicado", "encerrado", "cancelado"]),
      max_parcelas: z.number().int().min(1).max(21),
      idade_maioridade: z.number().int().min(0).max(21),
      exige_autorizacao_menor: z.boolean(),
      tem_onibus: z.boolean(),
      tem_hospedagem: z.boolean(),
      /** Sem o campo, fica como está. */
      alojamentos: z.array(z.enum(["quarto", "barraca"])).min(1, "Escolha quarto, barraca ou os dois").max(2).optional(),
      tem_inscricao: z.boolean(),
      alcance: z.enum(["igreja", "organizacao"]),
      cor: corIdentidade,
      /** Arte do evento, já com o nome escrito. Sem o campo, fica como está. */
      capa_url: imagemIdentidade.optional(),
      icone: z.enum(ICONES_EVENTO).nullable(),
    }),
    tipos: z
      .array(
        z.object({
          id: z.guid().nullish(),
          chave: z.string().min(1), // id temporário no navegador, liga tipo <-> preço
          nome: z.string().trim().min(2, "Dê um nome a cada tipo de ingresso").max(60),
          idade_min: z.number().int().min(0).max(120).nullish(),
          idade_max: z.number().int().min(0).max(120).nullish(),
        }),
      )
      .min(1, "Cadastre pelo menos um tipo de ingresso"),
    lotes: z.array(
      z.object({
        id: z.guid().nullish(),
        nome: z.string().trim().min(2).max(60),
        inicio: dataHora,
        fim: dataHora,
        vagas: z.number().int().min(1).nullish(),
        precos: z.record(z.string(), centavos), // chave do tipo -> centavos
      }),
    ),
    onibus: z.array(
      z.object({
        id: z.guid().nullish(),
        nome: z.string().trim().min(2).max(60),
        cidade_saida: z.string().trim().min(2, "Diga de onde sai cada ônibus").max(80),
        local_saida: z.string().trim().max(200).nullish(),
        saida_em: dataHora.nullish(),
        capacidade: z.number().int().min(1).max(200),
      }),
    ),
  })
  .superRefine((c, ctx) => {
    const { inicio, fim } = c.evento;
    if (!inicio !== !fim) ctx.addIssue({ code: "custom", message: "Preencha início e fim, ou deixe os dois vazios", path: ["evento", "fim"] });
    if (!inicio && c.onibus.some((o) => o.saida_em))
      ctx.addIssue({ code: "custom", message: "Sem a data do evento, deixe a saída dos ônibus sem horário", path: ["onibus"] });
    if (inicio && fim && Date.parse(fim) <= Date.parse(inicio))
      ctx.addIssue({ code: "custom", message: "O fim do evento precisa ser depois do início", path: ["evento", "fim"] });
    c.tipos.forEach((t, i) => {
      if (t.idade_min != null && t.idade_max != null && t.idade_min > t.idade_max)
        ctx.addIssue({ code: "custom", message: `Tipo "${t.nome}": idade mínima maior que a máxima`, path: ["tipos", i] });
    });
    const ordenados = [...c.lotes].sort((a, b) => Date.parse(a.inicio) - Date.parse(b.inicio));
    ordenados.forEach((l, i) => {
      if (Date.parse(l.fim) <= Date.parse(l.inicio))
        ctx.addIssue({ code: "custom", message: `${l.nome}: o fim precisa ser depois do início`, path: ["lotes"] });
      const prox = ordenados[i + 1];
      if (prox && Date.parse(prox.inicio) < Date.parse(l.fim))
        ctx.addIssue({ code: "custom", message: `${l.nome} e ${prox.nome} têm datas sobrepostas`, path: ["lotes"] });
      for (const t of c.tipos)
        if (l.precos[t.chave] == null)
          ctx.addIssue({ code: "custom", message: `${l.nome}: falta o preço de "${t.nome}"`, path: ["lotes"] });
    });
    if (c.evento.status === "publicado" && c.evento.tem_inscricao && c.lotes.length === 0)
      ctx.addIssue({ code: "custom", message: "Para publicar, cadastre pelo menos um lote", path: ["lotes"] });
  });

export type ConfigEvento = z.infer<typeof configSchema>;

export class ConfigError extends Error {}

/** Carrega o evento no formato da tela. */
export async function carregarConfig(eventoId: string): Promise<ConfigEvento & { id: string }> {
  const db = supabaseAdmin();
  const [{ data: e }, { data: tipos }, { data: lotes }, { data: precos }, { data: onibus }] = await Promise.all([
    db.from("eventos").select("*").eq("id", eventoId).single(),
    db.from("tipos_ingresso").select("*").eq("evento_id", eventoId).order("ordem"),
    db.from("lotes").select("*").eq("evento_id", eventoId).order("ordem"),
    db.from("precos").select("lote_id, tipo_ingresso_id, valor_centavos, lotes!inner(evento_id)").eq("lotes.evento_id", eventoId),
    db.from("onibus").select("*").eq("evento_id", eventoId).order("nome"),
  ]);
  if (!e) throw new ConfigError("Evento não encontrado");
  return {
    id: e.id,
    evento: {
      igreja_id: e.igreja_id,
      nome: e.nome,
      slug: e.slug,
      descricao: e.descricao,
      local: e.local,
      inicio: e.inicio,
      fim: e.fim,
      status: e.status,
      max_parcelas: e.max_parcelas,
      idade_maioridade: e.idade_maioridade,
      exige_autorizacao_menor: e.exige_autorizacao_menor,
      tem_onibus: e.tem_onibus,
      tem_hospedagem: e.tem_hospedagem,
      alojamentos: e.alojamentos,
      tem_inscricao: e.tem_inscricao,
      alcance: e.alcance,
      cor: e.cor,
      capa_url: e.capa_url,
      icone: e.icone,
    },
    tipos: (tipos ?? []).map((t) => ({ id: t.id, chave: t.id, nome: t.nome, idade_min: t.idade_min, idade_max: t.idade_max })),
    lotes: (lotes ?? []).map((l) => ({
      id: l.id,
      nome: l.nome,
      inicio: l.inicio,
      fim: l.fim,
      vagas: l.vagas,
      precos: Object.fromEntries(
        (precos ?? []).filter((p) => p.lote_id === l.id).map((p) => [p.tipo_ingresso_id, p.valor_centavos]),
      ),
    })),
    onibus: (onibus ?? []).map((o) => ({
      id: o.id,
      nome: o.nome,
      cidade_saida: o.cidade_saida,
      local_saida: o.local_saida,
      saida_em: o.saida_em,
      capacidade: o.capacidade,
    })),
  };
}

async function slugLivre(db: ReturnType<typeof supabaseAdmin>, slug: string, eventoId?: string) {
  let q = db.from("eventos").select("id").eq("slug", slug);
  if (eventoId) q = q.neq("id", eventoId);
  const { data } = await q.maybeSingle();
  return !data;
}

async function emUso(db: ReturnType<typeof supabaseAdmin>, coluna: "tipo_ingresso_id" | "lote_id" | "onibus_id", ids: string[]) {
  if (!ids.length) return false;
  const { count } = await db.from("inscricoes").select("id", { count: "exact", head: true }).in(coluna, ids);
  return (count ?? 0) > 0;
}

/**
 * Cria (sem eventoId) ou atualiza um evento com tudo que vem junto.
 * Validações que precisam do banco acontecem antes de qualquer escrita.
 */
export async function salvarConfig(c: ConfigEvento, eventoId?: string) {
  const db = supabaseAdmin();

  if (!(await slugLivre(db, c.evento.slug, eventoId)))
    throw new ConfigError(`O endereço "${c.evento.slug}" já é usado por outro evento.`);

  if (eventoId) {
    const [{ data: tiposAtuais }, { data: lotesAtuais }, { data: onibusAtuais }, { data: atual }] = await Promise.all([
      db.from("tipos_ingresso").select("id").eq("evento_id", eventoId),
      db.from("lotes").select("id").eq("evento_id", eventoId),
      db.from("onibus").select("id").eq("evento_id", eventoId),
      db.from("eventos").select("igreja_id").eq("id", eventoId).single(),
    ]);
    if (!c.evento.tem_inscricao) {
      const { count } = await db.from("inscricoes").select("id", { count: "exact", head: true }).eq("evento_id", eventoId);
      if (count) throw new ConfigError("Esse evento já tem inscrições.");
    }
    if (!c.evento.inicio) {
      const { count } = await db.from("evento_programacao").select("id", { count: "exact", head: true }).eq("evento_id", eventoId);
      if (count) throw new ConfigError("Esse evento já tem cronograma com data. Apague os itens antes de tirar a data.");
    }
    if (atual?.igreja_id !== c.evento.igreja_id) throw new ConfigError("Não dá para mudar o evento de igreja.");
    const fora = <T extends { id: string }>(atuais: T[] | null, novos: { id?: string | null }[]) =>
      (atuais ?? []).map((a) => a.id).filter((id) => !novos.some((n) => n.id === id));
    if (await emUso(db, "tipo_ingresso_id", fora(tiposAtuais, c.tipos)))
      throw new ConfigError("Um tipo de ingresso removido já tem inscrições. Renomeie em vez de apagar.");
    if (await emUso(db, "lote_id", fora(lotesAtuais, c.lotes)))
      throw new ConfigError("Um lote removido já tem inscrições. Ajuste as datas em vez de apagar.");
    if (await emUso(db, "onibus_id", fora(onibusAtuais, c.onibus)))
      throw new ConfigError("Um ônibus removido já tem passageiros. Mude as pessoas de ônibus antes.");
    // Os ids enviados precisam ser deste evento
    const donos = [
      [tiposAtuais, c.tipos],
      [lotesAtuais, c.lotes],
      [onibusAtuais, c.onibus],
    ] as const;
    for (const [atuais, novos] of donos)
      for (const n of novos)
        if (n.id && !(atuais ?? []).some((a) => a.id === n.id)) throw new ConfigError("Item de outro evento enviado.");
  }

  // Evento
  let id = eventoId;
  if (id) {
    const { error } = await db.from("eventos").update(c.evento).eq("id", id);
    if (error) throw error;
  } else {
    const { data, error } = await db.from("eventos").insert(c.evento).select("id").single();
    if (error) throw error;
    id = data.id as string;
  }

  // Apaga o que saiu (já conferido que não está em uso)
  const manter = (xs: { id?: string | null }[]) => xs.map((x) => x.id).filter(Boolean) as string[];
  const apagar = async (tabela: "tipos_ingresso" | "lotes" | "onibus", ids: string[]) => {
    let q = db.from(tabela).delete().eq("evento_id", id!);
    if (ids.length) q = q.not("id", "in", `(${ids.join(",")})`);
    const { error } = await q;
    if (error) throw error;
  };
  await apagar("lotes", manter(c.lotes));
  await apagar("tipos_ingresso", manter(c.tipos));
  await apagar("onibus", manter(c.onibus));

  // Tipos (guardando chave -> id real)
  const idDoTipo: Record<string, string> = {};
  for (const [ordem, t] of c.tipos.entries()) {
    const linha = { evento_id: id, nome: t.nome, idade_min: t.idade_min ?? null, idade_max: t.idade_max ?? null, ordem };
    if (t.id) {
      const { error } = await db.from("tipos_ingresso").update(linha).eq("id", t.id);
      if (error) throw error;
      idDoTipo[t.chave] = t.id;
    } else {
      const { data, error } = await db.from("tipos_ingresso").insert(linha).select("id").single();
      if (error) throw error;
      idDoTipo[t.chave] = data.id;
    }
  }

  // Lotes: ordem segue a data de início. Ordem é única por evento, então
  // primeiro joga os existentes para números altos para não colidir.
  const ordenados = [...c.lotes].sort((a, b) => Date.parse(a.inicio) - Date.parse(b.inicio));
  for (const [i, l] of ordenados.entries())
    if (l.id) {
      const { error } = await db.from("lotes").update({ ordem: 1000 + i }).eq("id", l.id);
      if (error) throw error;
    }
  for (const [i, l] of ordenados.entries()) {
    const linha = { evento_id: id, nome: l.nome, ordem: i + 1, inicio: l.inicio, fim: l.fim, vagas: l.vagas ?? null };
    let loteId = l.id;
    if (loteId) {
      const { error } = await db.from("lotes").update(linha).eq("id", loteId);
      if (error) throw error;
    } else {
      const { data, error } = await db.from("lotes").insert(linha).select("id").single();
      if (error) throw error;
      loteId = data.id;
    }
    const precos = Object.entries(l.precos)
      .filter(([chave]) => idDoTipo[chave])
      .map(([chave, valor]) => ({ lote_id: loteId, tipo_ingresso_id: idDoTipo[chave], valor_centavos: valor }));
    await db.from("precos").delete().eq("lote_id", loteId!);
    if (precos.length) {
      const { error } = await db.from("precos").insert(precos);
      if (error) throw error;
    }
  }

  // Ônibus
  for (const o of c.onibus) {
    const linha = {
      evento_id: id,
      nome: o.nome,
      cidade_saida: o.cidade_saida,
      local_saida: o.local_saida ?? null,
      saida_em: o.saida_em ?? null,
      capacidade: o.capacidade,
    };
    const { error } = o.id
      ? await db.from("onibus").update(linha).eq("id", o.id)
      : await db.from("onibus").insert(linha);
    if (error) throw error;
  }

  return id!;
}
