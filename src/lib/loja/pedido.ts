import "server-only";
import { z } from "zod";
import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { asaas, centavosParaReais, type BillingType } from "@/lib/asaas/client";
import { completarPessoa, cpfValido } from "@/lib/inscricao";
import { responderErro } from "@/lib/api";
import { MAX_PARCELAS_MAQUININHA } from "@/lib/loja/tipos";
import { vendaOnlineAtiva } from "@/lib/loja/catalogo";

type Db = ReturnType<typeof supabaseAdmin>;
const soDigitos = (s: string) => s.replace(/\D/g, "");

export class LojaError extends Error {}

const itemSchema = z.object({ variacao_id: z.guid(), quantidade: z.number().int().min(1).max(50) });

const compradorSchema = z.object({
  nome: z.string().trim().min(3),
  cpf: z.string().transform(soDigitos).refine(cpfValido, "CPF inválido"),
  telefone: z
    .string()
    .transform(soDigitos)
    .refine((t) => t.length >= 10 && t.length <= 13, "Telefone inválido"),
  email: z.email().nullish(),
});

/** Compra online (catálogo do app). Só quando lojas.venda_online = true. À vista. */
export const pedidoOnlineSchema = z.object({
  igreja_slug: z.string(),
  comprador: compradorSchema,
  itens: z.array(itemSchema).min(1).max(30),
  forma: z.enum(["PIX", "CREDIT_CARD", "BOLETO"]),
});

/** Venda no PDV. Comprador opcional (venda rápida de balcão). */
export const pedidoBalcaoSchema = z.object({
  comprador: compradorSchema.partial({ cpf: true, telefone: true, email: true }).nullish(),
  itens: z.array(itemSchema).min(1).max(30),
  forma: z.enum(["PIX", "DINHEIRO", "MAQUININHA"]),
  /** Só na maquininha (crédito). */
  parcelas: z.number().int().min(1).max(MAX_PARCELAS_MAQUININHA).default(1),
  entregar_agora: z.boolean().default(true),
  observacao: z.string().trim().max(300).nullish(),
});

/** Quanto tempo o estoque fica segurado esperando o pagamento online. */
const HORAS_RESERVA: Record<string, number> = { PIX: 24, CREDIT_CARD: 24, BOLETO: 72 };

const CONSUMIDOR_BALCAO = "Consumidor (balcão)";

async function upsertPessoa(db: Db, p: { nome: string; cpf?: string; telefone?: string; email?: string | null }) {
  if (p.cpf) {
    const { data } = await db.from("pessoas").select("id").eq("cpf", p.cpf).maybeSingle();
    if (data) return data.id as string;
  }
  const { data, error } = await db
    .from("pessoas")
    .insert({ nome: p.nome, cpf: p.cpf ?? null, telefone: p.telefone ?? null, email: p.email ?? null })
    .select("id")
    .single();
  if (error) throw error;
  return data.id as string;
}

/** Erros de regra do banco chegam como "LOJA: ..." */
async function criarPedidoNoBanco(
  db: Db,
  args: {
    igrejaId: string;
    compradorId: string;
    origem: "online" | "balcao";
    vendedorId: string | null;
    itens: z.infer<typeof itemSchema>[];
    expiraEm: string | null;
    observacao?: string | null;
  },
) {
  const { data, error } = await db
    .rpc("criar_pedido_loja", {
      p_igreja: args.igrejaId,
      p_comprador: args.compradorId,
      p_origem: args.origem,
      p_vendedor: args.vendedorId,
      p_itens: args.itens,
      p_expira_em: args.expiraEm,
      p_observacao: args.observacao ?? null,
    })
    .single<{ pedido_id: string; total: number; codigo_retirada: string }>();
  if (error) {
    if (error.message?.startsWith("LOJA:")) throw new LojaError(error.message.slice(5).trim());
    throw error;
  }
  return data;
}

async function registrarPagamentoManual(
  db: Db,
  pedidoId: string,
  forma: "DINHEIRO" | "MAQUININHA" | "ISENTO",
  total: number,
  recebidoPor: string | null,
  parcelas = 1,
) {
  const { data: pg, error } = await db
    .from("pagamentos")
    .insert({ pedido_id: pedidoId, gateway: "manual", forma, valor_centavos: total, recebido_por: recebidoPor, parcelas })
    .select("id")
    .single();
  if (error) throw error;
  const { error: eConf } = await db.rpc("confirmar_pagamento", {
    p_pagamento: pg.id,
    p_status: "recebido",
    p_valor_liquido: total,
    p_pago_em: new Date().toISOString(),
  });
  if (eConf) throw eConf;
}

async function cobrarNaAsaas(
  db: Db,
  args: {
    pedidoId: string;
    compradorId: string;
    comprador: { nome: string; cpf: string; telefone?: string; email?: string | null };
    forma: BillingType;
    total: number;
    descricao: string;
  },
) {
  const customerId = await obterClienteAsaas(db, args.compradorId, args.comprador);
  const vencimento = new Date(Date.now() + (args.forma === "BOLETO" ? 3 : 1) * 864e5).toISOString().slice(0, 10);
  const cobranca = await asaas.criarCobranca({
    customer: customerId,
    billingType: args.forma,
    value: centavosParaReais(args.total),
    dueDate: vencimento,
    description: args.descricao,
    externalReference: args.pedidoId,
  });
  const pix = args.forma === "PIX" ? await asaas.pixQrCode(cobranca.id) : null;

  const { error } = await db.from("pagamentos").insert({
    pedido_id: args.pedidoId,
    gateway: "asaas",
    forma: args.forma,
    valor_centavos: args.total,
    asaas_payment_id: cobranca.id,
    asaas_customer_id: customerId,
    invoice_url: cobranca.invoiceUrl ?? null,
    pix_copia_cola: pix?.payload ?? null,
    pix_qr_base64: pix?.encodedImage ?? null,
    vencimento: cobranca.dueDate,
  });
  if (error) throw error;
}

async function obterClienteAsaas(
  db: Db,
  pessoaId: string,
  c: { nome: string; cpf: string; telefone?: string; email?: string | null },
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

/** pessoaId: quem está logado no app. O pedido fica no nome dela, pra aparecer em Minhas compras. */
export async function criarPedidoOnline(input: z.infer<typeof pedidoOnlineSchema>, pessoaId?: string) {
  const db = supabaseAdmin();
  const { data: igreja } = await db
    .from("igrejas")
    .select("id, nome")
    .eq("slug", input.igreja_slug)
    .eq("ativa", true)
    .maybeSingle();
  if (!igreja) throw new LojaError("Loja não encontrada.");
  if (!(await vendaOnlineAtiva(igreja.id))) throw new LojaError("A loja desta igreja vende só no balcão por enquanto.");

  const compradorId = pessoaId ?? (await upsertPessoa(db, input.comprador));
  if (pessoaId) await completarPessoa(db, pessoaId, { cpf: input.comprador.cpf, telefone: input.comprador.telefone });
  await db
    .from("vinculos")
    .upsert({ pessoa_id: compradorId, igreja_id: igreja.id }, { onConflict: "pessoa_id,igreja_id", ignoreDuplicates: true });

  const ped = await criarPedidoNoBanco(db, {
    igrejaId: igreja.id,
    compradorId,
    origem: "online",
    vendedorId: null,
    itens: input.itens,
    expiraEm: new Date(Date.now() + HORAS_RESERVA[input.forma] * 3600e3).toISOString(),
  });

  try {
    if (ped.total === 0) await registrarPagamentoManual(db, ped.pedido_id, "ISENTO", 0, null);
    else
      await cobrarNaAsaas(db, {
        pedidoId: ped.pedido_id,
        compradorId,
        comprador: input.comprador,
        forma: input.forma,
        total: ped.total,
        descricao: `Loja ${igreja.nome} - pedido ${ped.codigo_retirada}`,
      });
  } catch (err) {
    await db.rpc("estornar_pedido", { p_pedido: ped.pedido_id, p_status: "cancelado" });
    throw err;
  }
  return { pedidoId: ped.pedido_id, total: ped.total };
}

export async function criarPedidoBalcao(
  igrejaId: string,
  vendedorId: string,
  input: z.infer<typeof pedidoBalcaoSchema>,
) {
  const db = supabaseAdmin();
  const c = input.comprador;
  if (input.forma === "PIX" && !c?.cpf) throw new LojaError("PIX pelo app precisa do CPF do comprador.");
  if (input.parcelas > 1 && input.forma !== "MAQUININHA") throw new LojaError("Parcelamento só na maquininha.");

  const compradorId = c?.nome
    ? await upsertPessoa(db, { nome: c.nome, cpf: c.cpf, telefone: c.telefone, email: c.email })
    : await consumidorBalcao(db);
  if (c?.nome) {
    await db
      .from("vinculos")
      .upsert({ pessoa_id: compradorId, igreja_id: igrejaId }, { onConflict: "pessoa_id,igreja_id", ignoreDuplicates: true });
  }

  const ped = await criarPedidoNoBanco(db, {
    igrejaId,
    compradorId,
    origem: "balcao",
    vendedorId,
    itens: input.itens,
    // PIX gerado no balcão segura o estoque por 30 min
    expiraEm: input.forma === "PIX" ? new Date(Date.now() + 30 * 60e3).toISOString() : null,
    observacao: input.observacao,
  });

  try {
    if (input.forma === "PIX") {
      await cobrarNaAsaas(db, {
        pedidoId: ped.pedido_id,
        compradorId,
        comprador: { nome: c!.nome!, cpf: c!.cpf!, telefone: c?.telefone, email: c?.email },
        forma: "PIX",
        total: ped.total,
        descricao: `Loja (balcão) - pedido ${ped.codigo_retirada}`,
      });
    } else {
      await registrarPagamentoManual(
        db,
        ped.pedido_id,
        ped.total === 0 ? "ISENTO" : (input.forma as "DINHEIRO" | "MAQUININHA"),
        ped.total,
        vendedorId,
        input.parcelas,
      );
      if (input.entregar_agora) await marcarEntregue(ped.pedido_id, vendedorId);
    }
  } catch (err) {
    await db.rpc("estornar_pedido", { p_pedido: ped.pedido_id, p_status: "cancelado" });
    throw err;
  }
  return { pedidoId: ped.pedido_id, total: ped.total, codigo: ped.codigo_retirada };
}

/** Pessoa genérica para venda rápida sem identificação (uma por instalação). */
async function consumidorBalcao(db: Db) {
  const { data } = await db.from("pessoas").select("id").eq("nome", CONSUMIDOR_BALCAO).is("cpf", null).limit(1).maybeSingle();
  if (data) return data.id as string;
  return upsertPessoa(db, { nome: CONSUMIDOR_BALCAO });
}

/** Marca todos os itens ainda não entregues do pedido. Só pedido pago. */
export async function marcarEntregue(pedidoId: string, porId: string) {
  const db = supabaseAdmin();
  const { data: ped } = await db.from("pedidos").select("status").eq("id", pedidoId).maybeSingle();
  if (!ped) throw new LojaError("Pedido não encontrado.");
  if (ped.status !== "pago") throw new LojaError(`Pedido está ${ped.status}: só entrega pedido pago.`);
  const { error } = await db
    .from("itens_pedido")
    .update({ entregue_em: new Date().toISOString(), entregue_por: porId, estoque_reservado: false })
    .eq("pedido_id", pedidoId)
    .is("entregue_em", null);
  if (error) throw error;
}

export function responderErroLoja(err: unknown) {
  if (err instanceof LojaError) return NextResponse.json({ error: err.message }, { status: 422 });
  return responderErro(err);
}
