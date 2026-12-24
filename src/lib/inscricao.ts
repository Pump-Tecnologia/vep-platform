import "server-only";
import { z } from "zod";
import { refIdade } from "@/lib/datas";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { asaas, centavosParaReais, type BillingType } from "@/lib/asaas/client";

const soDigitos = (s: string) => s.replace(/\D/g, "");

const cpf = z
  .string()
  .transform(soDigitos)
  .refine(cpfValido, "CPF inválido");

const telefone = z
  .string()
  .transform(soDigitos)
  .refine((t) => t.length >= 10 && t.length <= 13, "Telefone inválido");

const participanteSchema = z.object({
  /** Só vale pra quem está logado: a própria pessoa ou um dependente dela. */
  pessoa_id: z.guid().nullish(),
  nome: z.string().trim().min(3),
  cpf: cpf.optional(),
  data_nascimento: z.iso.date(),
  sexo: z.enum(["M", "F"]),
  tipo_ingresso_id: z.guid(),
  onibus_id: z.guid().nullish(),
  restricoes_alimentares: z.string().trim().max(500).nullish(),
  /** Obrigatório quando o evento oferece quarto e barraca. */
  alojamento: z.enum(["quarto", "barraca"]).nullish(),
  camiseta: z.string().trim().max(10).nullish(),
  autorizacao: z
    .object({
      responsavel_nome: z.string().trim().min(3),
      responsavel_cpf: cpf,
      responsavel_telefone: telefone,
      parentesco: z.string().trim().min(2),
      aceite: z.literal(true),
    })
    .nullish(),
});

export const inscricaoSchema = z.object({
  evento_slug: z.string(),
  comprador: z.object({
    nome: z.string().trim().min(3),
    cpf,
    telefone,
    email: z.email().nullish(),
  }),
  participantes: z.array(participanteSchema).min(1).max(10),
  forma: z.enum(["PIX", "CREDIT_CARD", "BOLETO", "DINHEIRO", "MAQUININHA"]),
  parcelas: z.number().int().min(1).max(21).default(1),
});

export type InscricaoInput = z.infer<typeof inscricaoSchema>;

export const TERMO_AUTORIZACAO_V1 =
  "Autorizo a participação do menor no evento, declaro ser seu responsável legal e assumo as informações prestadas como verdadeiras. (termo v1)";

export class InscricaoError extends Error {}

/**
 * Quanto tempo a vaga fica segura esperando o pagamento online.
 * PIX/cartão: 48h (vencimento da cobrança em 1 dia + folga).
 * Boleto: 6 dias (vencimento em 3 dias + compensação bancária).
 * Passou disso, o cron expira o pedido e libera a vaga.
 */
export function prazoReserva(forma: string, agora = new Date()) {
  const horas = forma === "BOLETO" ? 6 * 24 : 48;
  return new Date(agora.getTime() + horas * 36e5);
}

export function idadeEm(nascimento: string, data: Date) {
  const n = new Date(nascimento + "T12:00:00Z");
  let idade = data.getUTCFullYear() - n.getUTCFullYear();
  const m = data.getUTCMonth() - n.getUTCMonth();
  if (m < 0 || (m === 0 && data.getUTCDate() < n.getUTCDate())) idade--;
  return idade;
}

export function hojeMaisDias(dias: number) {
  const d = new Date(Date.now() + dias * 864e5);
  return d.toISOString().slice(0, 10);
}

/**
 * Acha pessoa por CPF; senão cria. Não sobrescreve dados existentes, só completa o que estiver vazio.
 * O e-mail NÃO é completado: ele liga a conta do app ao cadastro, e este formulário é público.
 */
export async function upsertPessoa(
  db: ReturnType<typeof supabaseAdmin>,
  p: { nome: string; cpf?: string; telefone?: string; email?: string | null; data_nascimento?: string; sexo?: "M" | "F" },
) {
  if (p.cpf) {
    const { data } = await db
      .from("pessoas")
      .select("id, telefone, data_nascimento, sexo")
      .eq("cpf", p.cpf)
      .maybeSingle();
    if (data) {
      const completar = Object.fromEntries(
        (["telefone", "data_nascimento", "sexo"] as const)
          .filter((k) => data[k] == null && p[k] != null)
          .map((k) => [k, p[k]]),
      );
      if (Object.keys(completar).length) await db.from("pessoas").update(completar).eq("id", data.id);
      return data.id as string;
    }
  }
  const { data, error } = await db
    .from("pessoas")
    .insert({
      nome: p.nome,
      cpf: p.cpf ?? null,
      telefone: p.telefone ?? null,
      email: p.email ?? null,
      data_nascimento: p.data_nascimento ?? null,
      sexo: p.sexo ?? null,
    })
    .select("id")
    .single();
  if (error) throw error;
  return data.id as string;
}

/** Completa o cadastro de quem está logado com o que ela digitou agora. CPF que já é de outro cadastro fica de fora. */
export async function completarPessoa(
  db: ReturnType<typeof supabaseAdmin>,
  id: string,
  dados: { cpf?: string; telefone?: string; data_nascimento?: string; sexo?: "M" | "F" },
) {
  for (const [campo, valor] of Object.entries(dados)) if (valor) await db.from("pessoas").update({ [campo]: valor }).eq("id", id).is(campo, null);
}

export interface MetaInscricao {
  /** Pessoa logada no app: compra no nome dela e pode inscrever os dependentes sem duplicar cadastro. */
  conta?: { pessoaId: string; dependentes: string[] } | null;
  ip?: string | null;
  origem?: "online" | "balcao";
  vendedorId?: string | null; // obrigatório no balcão
}

const FORMAS_MANUAIS = ["DINHEIRO", "MAQUININHA"] as const;

export async function criarInscricao(input: InscricaoInput, meta: MetaInscricao = {}) {
  const db = supabaseAdmin();
  const origem = meta.origem ?? "online";
  const manual = (FORMAS_MANUAIS as readonly string[]).includes(input.forma);
  if (manual && (origem !== "balcao" || !meta.vendedorId)) {
    throw new InscricaoError("Pagamento em dinheiro ou maquininha só no balcão.");
  }

  const { data: evento } = await db
    .from("eventos")
    .select("*")
    .eq("slug", input.evento_slug)
    .eq("status", "publicado")
    .eq("tem_inscricao", true)
    .maybeSingle();
  if (!evento) throw new InscricaoError("Evento não encontrado ou fora do período de inscrição.");

  if (input.parcelas > 1 && (input.forma !== "CREDIT_CARD" || input.parcelas > evento.max_parcelas)) {
    throw new InscricaoError(`Parcelamento só no cartão, em até ${evento.max_parcelas}x.`);
  }

  const { data: lote } = await db.rpc("lote_vigente", { p_evento: evento.id }).maybeSingle<{ id: string; nome: string }>();
  if (!lote?.id) throw new InscricaoError("Inscrições encerradas: não há lote disponível.");

  const [{ data: tipos }, { data: precos }, { data: onibus }] = await Promise.all([
    db.from("tipos_ingresso").select("*").eq("evento_id", evento.id),
    db.from("precos").select("*").eq("lote_id", lote.id),
    db.from("onibus").select("id, capacidade").eq("evento_id", evento.id),
  ]);

  const inicioEvento = refIdade(evento.inicio);
  const itens = input.participantes.map((p) => {
    const tipo = tipos?.find((t) => t.id === p.tipo_ingresso_id);
    if (!tipo) throw new InscricaoError(`Tipo de ingresso inválido para ${p.nome}.`);
    const idade = idadeEm(p.data_nascimento, inicioEvento);
    if ((tipo.idade_min != null && idade < tipo.idade_min) || (tipo.idade_max != null && idade > tipo.idade_max)) {
      throw new InscricaoError(`${p.nome} tem ${idade} anos e não se encaixa em "${tipo.nome}".`);
    }
    const menor = idade < evento.idade_maioridade;
    if (menor && evento.exige_autorizacao_menor && !p.autorizacao) {
      throw new InscricaoError(`${p.nome} é menor de idade: a autorização do responsável é obrigatória.`);
    }
    if (!menor && !p.cpf) throw new InscricaoError(`CPF obrigatório para ${p.nome}.`);
    if (p.onibus_id && !onibus?.some((o) => o.id === p.onibus_id)) {
      throw new InscricaoError("Ônibus inválido.");
    }
    const opcoes: string[] = evento.tem_hospedagem ? evento.alojamentos : [];
    if (p.alojamento && !opcoes.includes(p.alojamento)) throw new InscricaoError(`Este evento não tem ${p.alojamento}.`);
    if (opcoes.length > 1 && !p.alojamento) throw new InscricaoError(`Escolha quarto ou barraca pra ${p.nome}.`);
    const alojamento = p.alojamento ?? opcoes[0] ?? null;
    const preco = precos?.find((pr) => pr.tipo_ingresso_id === tipo.id);
    if (!preco) throw new InscricaoError(`Sem preço para "${tipo.nome}" no ${lote.nome}.`);
    return { p, tipo, valor: preco.valor_centavos as number, menor, alojamento };
  });

  // Capacidade dos ônibus
  for (const o of onibus ?? []) {
    const novos = itens.filter((i) => i.p.onibus_id === o.id).length;
    if (!novos) continue;
    const { count } = await db
      .from("inscricoes")
      .select("id", { count: "exact", head: true })
      .eq("onibus_id", o.id)
      .neq("status", "cancelada");
    if ((count ?? 0) + novos > o.capacidade) throw new InscricaoError("Ônibus escolhido está lotado.");
  }

  const total = itens.reduce((s, i) => s + i.valor, 0);

  const daConta = new Set(meta.conta ? [meta.conta.pessoaId, ...meta.conta.dependentes] : []);
  if (input.participantes.some((p) => p.pessoa_id && !daConta.has(p.pessoa_id))) throw new InscricaoError("Entre na sua conta de novo pra inscrever a família.");
  const compradorId = meta.conta?.pessoaId ?? (await upsertPessoa(db, input.comprador));
  if (meta.conta) await completarPessoa(db, compradorId, { cpf: input.comprador.cpf, telefone: input.comprador.telefone });
  await db.from("vinculos").upsert(
    { pessoa_id: compradorId, igreja_id: evento.igreja_id },
    { onConflict: "pessoa_id,igreja_id", ignoreDuplicates: true },
  );

  const { data: pedido, error: ePedido } = await db
    .from("pedidos")
    .insert({
      igreja_id: evento.igreja_id,
      comprador_id: compradorId,
      origem,
      vendedor_id: meta.vendedorId ?? null,
      valor_centavos: total,
      expira_em: prazoReserva(input.forma).toISOString(),
    })
    .select("id")
    .single();
  if (ePedido) throw ePedido;

  try {
    for (const { p, tipo, valor, alojamento } of itens) {
      // Comprador que também participa: completa nascimento/sexo no cadastro dele
      if (p.pessoa_id) await completarPessoa(db, p.pessoa_id, { cpf: p.cpf, data_nascimento: p.data_nascimento, sexo: p.sexo });
      const pessoaId = p.pessoa_id ?? await upsertPessoa(db, { nome: p.nome, cpf: p.cpf, data_nascimento: p.data_nascimento, sexo: p.sexo });

      const { data: insc, error: eInsc } = await db
        .from("inscricoes")
        .insert({
          evento_id: evento.id,
          pedido_id: pedido.id,
          pessoa_id: pessoaId,
          lote_id: lote.id,
          tipo_ingresso_id: tipo.id,
          valor_centavos: valor,
          onibus_id: p.onibus_id ?? null,
          alojamento,
          restricoes_alimentares: p.restricoes_alimentares ?? null,
          camiseta: p.camiseta ?? null,
        })
        .select("id")
        .single();
      if (eInsc) {
        if (eInsc.code === "23505") throw new InscricaoError(`${p.nome} já está inscrito(a) neste evento.`);
        throw eInsc;
      }

      if (p.autorizacao) {
        const { error } = await db.from("autorizacoes_menor").insert({
          inscricao_id: insc.id,
          responsavel_nome: p.autorizacao.responsavel_nome,
          responsavel_cpf: p.autorizacao.responsavel_cpf,
          responsavel_telefone: p.autorizacao.responsavel_telefone,
          parentesco: p.autorizacao.parentesco,
          aceite_texto: TERMO_AUTORIZACAO_V1,
          ip: meta.ip ?? null,
        });
        if (error) throw error;
      }
    }

    // Evento gratuito / só isentos, ou pagamento recebido em mãos no balcão
    if (total === 0 || manual) {
      const { data: pg, error: ePg } = await db
        .from("pagamentos")
        .insert({
          pedido_id: pedido.id,
          gateway: "manual",
          forma: total === 0 ? "ISENTO" : input.forma,
          valor_centavos: total,
          recebido_por: meta.vendedorId ?? null,
        })
        .select("id")
        .single();
      if (ePg) throw ePg;
      const { error: eConf } = await db.rpc("confirmar_pagamento", {
        p_pagamento: pg.id,
        p_status: "recebido",
        p_valor_liquido: total,
        p_pago_em: new Date().toISOString(),
      });
      if (eConf) throw eConf;
      return { pedidoId: pedido.id, total, pagamento: null };
    }

    const customerId = await obterClienteAsaas(db, compradorId, input.comprador);
    const cobranca = await asaas.criarCobranca({
      customer: customerId,
      billingType: input.forma as BillingType,
      value: centavosParaReais(total),
      dueDate: hojeMaisDias(input.forma === "BOLETO" ? 3 : 1),
      description: `${evento.nome} - ${itens.length} inscrição(ões) - ${lote.nome}`,
      externalReference: pedido.id,
      installmentCount: input.parcelas > 1 ? input.parcelas : undefined,
    });

    let pix: { encodedImage: string; payload: string } | null = null;
    if (input.forma === "PIX") pix = await asaas.pixQrCode(cobranca.id);

    const { error: ePg } = await db.from("pagamentos").insert({
      pedido_id: pedido.id,
      gateway: "asaas",
      forma: input.forma,
      valor_centavos: total,
      parcelas: input.parcelas,
      asaas_payment_id: cobranca.id,
      asaas_installment_id: cobranca.installment ?? null,
      asaas_customer_id: customerId,
      invoice_url: cobranca.invoiceUrl ?? null,
      pix_copia_cola: pix?.payload ?? null,
      pix_qr_base64: pix?.encodedImage ?? null,
      vencimento: cobranca.dueDate,
    });
    if (ePg) throw ePg;

    return {
      pedidoId: pedido.id,
      total,
      pagamento: {
        invoiceUrl: cobranca.invoiceUrl ?? null,
        pixCopiaCola: pix?.payload ?? null,
        pixQrBase64: pix?.encodedImage ?? null,
      },
    };
  } catch (err) {
    // Desfaz a reserva para não prender vaga/ônibus
    await db.rpc("estornar_pedido", { p_pedido: pedido.id, p_status: "cancelado" });
    throw err;
  }
}

export async function obterClienteAsaas(
  db: ReturnType<typeof supabaseAdmin>,
  pessoaId: string,
  c: InscricaoInput["comprador"],
) {
  const { data } = await db.from("asaas_clientes").select("asaas_customer_id").eq("pessoa_id", pessoaId).maybeSingle();
  if (data) return data.asaas_customer_id as string;
  const cli = await asaas.criarCliente({
    name: c.nome,
    cpfCnpj: c.cpf,
    email: c.email,
    mobilePhone: c.telefone,
    externalReference: pessoaId,
  });
  await db.from("asaas_clientes").insert({ pessoa_id: pessoaId, asaas_customer_id: cli.id });
  return cli.id;
}

export function cpfValido(cpf: string) {
  if (!/^\d{11}$/.test(cpf) || /^(\d)\1{10}$/.test(cpf)) return false;
  const dv = (base: string, peso: number) => {
    let soma = 0;
    for (const ch of base) soma += Number(ch) * peso--;
    const r = (soma * 10) % 11;
    return r === 10 ? 0 : r;
  };
  return dv(cpf.slice(0, 9), 10) === Number(cpf[9]) && dv(cpf.slice(0, 10), 11) === Number(cpf[10]);
}
