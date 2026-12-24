import "server-only";
import { z } from "zod";
import { refIdade } from "@/lib/datas";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { asaas, AsaasError, centavosParaReais, type BillingType } from "@/lib/asaas/client";
import {
  InscricaoError,
  cpfValido,
  hojeMaisDias,
  idadeEm,
  obterClienteAsaas,
  prazoReserva,
  upsertPessoa,
} from "@/lib/inscricao";

/**
 * Operação financeira de um pedido: baixa manual, nova cobrança,
 * cancelamento (total ou parcial), reembolso e transferência de inscrição.
 * Toda ação fica no historico_pedido.
 */

type Db = ReturnType<typeof supabaseAdmin>;

export class OperacaoError extends InscricaoError {}

export interface Saldo {
  valor: number;
  pago: number;
  reembolsado: number;
  saldo: number;
}

export async function saldoDoPedido(db: Db, pedidoId: string): Promise<Saldo> {
  const { data, error } = await db.rpc("pedido_saldo", { p_pedido: pedidoId }).single<Saldo>();
  if (error) throw error;
  return data;
}

async function registrar(db: Db, pedidoId: string, acao: string, feitoPor: string | null, detalhes: object = {}) {
  await db.from("historico_pedido").insert({ pedido_id: pedidoId, acao, feito_por: feitoPor, detalhes });
}

/** Pedido com tudo que a tela/ações precisam. */
export async function carregarPedido(pedidoId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(pedidoId)) return null;
  const db = supabaseAdmin();
  const { data } = await db
    .from("pedidos")
    .select(
      `*, comprador:pessoas!pedidos_comprador_id_fkey(id, nome, cpf, telefone, email),
       inscricoes(id, status, valor_centavos, codigo, evento_id, pessoa_id, quarto_id,
         pessoas(id, nome, cpf, data_nascimento, sexo), tipos_ingresso(id, nome), lotes(nome), onibus(nome)),
       itens_pedido(id, quantidade, valor_unitario_centavos, entregue_em),
       pagamentos(*), reembolsos(*), historico_pedido(*)`,
    )
    .eq("id", pedidoId)
    .maybeSingle();
  if (!data) return null;
  const saldo = await saldoDoPedido(db, pedidoId);
  return { ...data, saldo } as PedidoCompleto;
}

export interface PagamentoRow {
  id: string;
  gateway: "asaas" | "manual";
  forma: string;
  status: string;
  valor_centavos: number;
  parcelas: number;
  asaas_payment_id: string | null;
  asaas_installment_id: string | null;
  invoice_url: string | null;
  pix_copia_cola: string | null;
  pix_qr_base64: string | null;
  vencimento: string | null;
  pago_em: string | null;
  observacao: string | null;
  created_at: string;
}

export interface PedidoCompleto {
  id: string;
  igreja_id: string;
  status: "pendente" | "pago" | "cancelado" | "reembolsado" | "expirado";
  origem: string;
  valor_centavos: number;
  expira_em: string | null;
  requer_atencao: string | null;
  motivo_cancelamento: string | null;
  created_at: string;
  comprador: { id: string; nome: string; cpf: string | null; telefone: string | null; email: string | null };
  inscricoes: {
    id: string;
    status: "pendente" | "confirmada" | "cancelada";
    valor_centavos: number;
    codigo: string;
    evento_id: string;
    pessoa_id: string;
    quarto_id: string | null;
    pessoas: { id: string; nome: string; cpf: string | null; data_nascimento: string | null; sexo: string | null };
    tipos_ingresso: { id: string; nome: string };
    lotes: { nome: string } | null;
    onibus: { nome: string } | null;
  }[];
  itens_pedido: { id: string; quantidade: number; valor_unitario_centavos: number; entregue_em: string | null }[];
  pagamentos: PagamentoRow[];
  reembolsos: {
    id: string;
    pagamento_id: string;
    valor_centavos: number;
    gateway: string;
    status: string;
    motivo: string;
    erro: string | null;
    created_at: string;
  }[];
  historico_pedido: { id: number; acao: string; feito_por: string | null; detalhes: Record<string, unknown>; created_at: string }[];
  saldo: Saldo;
}

/** Cancela na Asaas as cobranças que marcamos como canceladas aqui. */
export async function cancelarCobrancasNaAsaas(db: Db, pedidoId?: string) {
  let q = db
    .from("pagamentos")
    .select("id, asaas_payment_id, asaas_installment_id")
    .eq("gateway", "asaas")
    .eq("status", "cancelado")
    .is("asaas_cancelado_em", null)
    .limit(100);
  if (pedidoId) q = q.eq("pedido_id", pedidoId);
  const { data } = await q;
  let ok = 0;
  const falhas: string[] = [];
  const parcelamentosFeitos = new Set<string>();
  for (const pg of data ?? []) {
    try {
      if (pg.asaas_installment_id) {
        if (!parcelamentosFeitos.has(pg.asaas_installment_id)) {
          await asaas.cancelarParcelamento(pg.asaas_installment_id);
          parcelamentosFeitos.add(pg.asaas_installment_id);
        }
      } else if (pg.asaas_payment_id) {
        await asaas.cancelarCobranca(pg.asaas_payment_id);
      }
    } catch (err) {
      // 404 = já não existe na Asaas; qualquer outro erro tenta de novo no próximo ciclo
      if (!(err instanceof AsaasError && err.status === 404)) {
        falhas.push(pg.id);
        continue;
      }
    }
    await db.from("pagamentos").update({ asaas_cancelado_em: new Date().toISOString() }).eq("id", pg.id);
    ok++;
  }
  return { cancelados: ok, falhas };
}

// ---------------------------------------------------------------------
// Baixa manual
// ---------------------------------------------------------------------
export const baixaSchema = z.object({
  forma: z.enum(["DINHEIRO", "MAQUININHA", "PIX", "ISENTO"]), // PIX = caiu direto na conta da igreja
  valor_centavos: z.number().int().positive().optional(), // padrão: saldo todo
  observacao: z.string().trim().max(500).optional(),
});

/**
 * Registra pagamento recebido fora da Asaas (dinheiro, maquininha, PIX direto
 * ou isenção). Aceita pedido pendente ou expirado (reativa se der).
 * Se quitar o pedido, cancela a cobrança da Asaas em aberto para ninguém pagar duas vezes.
 */
export async function darBaixa(pedidoId: string, input: z.infer<typeof baixaSchema>, porId: string) {
  const db = supabaseAdmin();
  const { data: pedido } = await db.from("pedidos").select("id, status").eq("id", pedidoId).single();
  if (!pedido || !["pendente", "expirado"].includes(pedido.status)) {
    throw new OperacaoError(`Pedido ${pedido?.status ?? "inexistente"}: não dá para dar baixa.`);
  }
  const saldo = await saldoDoPedido(db, pedidoId);
  if (saldo.saldo <= 0) throw new OperacaoError("Pedido já está quitado.");
  const valor = input.forma === "ISENTO" ? saldo.saldo : (input.valor_centavos ?? saldo.saldo);
  if (valor > saldo.saldo) throw new OperacaoError("Valor maior que o saldo do pedido.");

  const quita = valor === saldo.saldo;
  if (quita) {
    // Cobrança online em aberto vira cancelada antes de confirmar (evita pagamento em dobro)
    await db.from("pagamentos").update({ status: "cancelado" }).eq("pedido_id", pedidoId).eq("gateway", "asaas").in("status", ["pendente", "vencido"]);
  }

  const { data: pg, error } = await db
    .from("pagamentos")
    .insert({
      pedido_id: pedidoId,
      gateway: "manual",
      forma: input.forma,
      valor_centavos: valor,
      recebido_por: porId,
      observacao: input.observacao ?? null,
    })
    .select("id")
    .single();
  if (error) throw error;

  const { error: eConf } = await db.rpc("confirmar_pagamento", {
    p_pagamento: pg.id,
    p_status: "recebido",
    p_valor_liquido: valor,
    p_pago_em: new Date().toISOString(),
  });
  if (eConf) throw eConf;

  await registrar(db, pedidoId, "baixa_manual", porId, { forma: input.forma, valor_centavos: valor, observacao: input.observacao });
  if (quita) await cancelarCobrancasNaAsaas(db, pedidoId);
  return { valor, quitado: quita };
}

// ---------------------------------------------------------------------
// Nova cobrança (saldo em aberto)
// ---------------------------------------------------------------------
export const cobrancaSchema = z.object({
  forma: z.enum(["PIX", "BOLETO", "CREDIT_CARD"]),
  parcelas: z.number().int().min(1).max(21).default(1),
});

/**
 * Gera cobrança nova na Asaas para o saldo do pedido pendente (ex.: PIX venceu,
 * trocou de forma, cancelou parte das inscrições). Cancela as anteriores em aberto
 * e estende a reserva da vaga. Usada pela equipe e pelo próprio comprador.
 */
export async function gerarNovaCobranca(pedidoId: string, input: z.infer<typeof cobrancaSchema>, porId: string | null) {
  const db = supabaseAdmin();
  const { data: pedido } = await db
    .from("pedidos")
    .select("id, status, expira_em, comprador:pessoas!pedidos_comprador_id_fkey(id, nome, cpf, telefone, email), inscricoes(evento_id, status)")
    .eq("id", pedidoId)
    .single();
  if (!pedido || pedido.status !== "pendente") throw new OperacaoError("Só pedido pendente recebe nova cobrança.");

  const comprador = pedido.comprador as unknown as { id: string; nome: string; cpf: string | null; telefone: string | null; email: string | null };
  if (!comprador.cpf) throw new OperacaoError("Comprador sem CPF: cadastre o CPF antes de gerar cobrança online.");

  const eventoId = (pedido.inscricoes as { evento_id: string; status: string }[]).find((i) => i.status !== "cancelada")?.evento_id;
  let maxParcelas = 1;
  let descricao = "Pedido";
  if (eventoId) {
    const { data: ev } = await db.from("eventos").select("nome, max_parcelas, status").eq("id", eventoId).single();
    if (ev) {
      maxParcelas = ev.max_parcelas;
      descricao = ev.nome;
    }
  }
  if (input.parcelas > 1 && (input.forma !== "CREDIT_CARD" || input.parcelas > maxParcelas)) {
    throw new OperacaoError(`Parcelamento só no cartão, em até ${maxParcelas}x.`);
  }

  const saldo = await saldoDoPedido(db, pedidoId);
  if (saldo.saldo <= 0) throw new OperacaoError("Pedido sem saldo em aberto.");

  await db.from("pagamentos").update({ status: "cancelado" }).eq("pedido_id", pedidoId).eq("gateway", "asaas").in("status", ["pendente", "vencido"]);
  await cancelarCobrancasNaAsaas(db, pedidoId);

  const customerId = await obterClienteAsaas(db, comprador.id, {
    nome: comprador.nome,
    cpf: comprador.cpf,
    telefone: comprador.telefone ?? "",
    email: comprador.email,
  });
  const cobranca = await asaas.criarCobranca({
    customer: customerId,
    billingType: input.forma as BillingType,
    value: centavosParaReais(saldo.saldo),
    dueDate: hojeMaisDias(input.forma === "BOLETO" ? 3 : 1),
    description: `${descricao} - saldo do pedido`,
    externalReference: pedidoId,
    installmentCount: input.parcelas > 1 ? input.parcelas : undefined,
  });
  const pix = input.forma === "PIX" ? await asaas.pixQrCode(cobranca.id) : null;

  const { error } = await db.from("pagamentos").insert({
    pedido_id: pedidoId,
    gateway: "asaas",
    forma: input.forma,
    valor_centavos: saldo.saldo,
    parcelas: input.parcelas,
    asaas_payment_id: cobranca.id,
    asaas_installment_id: cobranca.installment ?? null,
    asaas_customer_id: customerId,
    invoice_url: cobranca.invoiceUrl ?? null,
    pix_copia_cola: pix?.payload ?? null,
    pix_qr_base64: pix?.encodedImage ?? null,
    vencimento: cobranca.dueDate,
  });
  if (error) throw error;

  // Reserva estendida a partir de agora (nunca encurta)
  const novaExpiracao = prazoReserva(input.forma);
  if (!pedido.expira_em || new Date(pedido.expira_em) < novaExpiracao) {
    await db.from("pedidos").update({ expira_em: novaExpiracao.toISOString() }).eq("id", pedidoId);
  }
  // Lembretes de WhatsApp recomeçam com o novo prazo
  await db.from("fila_whatsapp").delete().eq("pedido_id", pedidoId).eq("status", "pendente");

  await registrar(db, pedidoId, "nova_cobranca", porId, { forma: input.forma, parcelas: input.parcelas, valor_centavos: saldo.saldo });
  return {
    valor: saldo.saldo,
    invoiceUrl: cobranca.invoiceUrl ?? null,
    pixCopiaCola: pix?.payload ?? null,
    pixQrBase64: pix?.encodedImage ?? null,
  };
}

// ---------------------------------------------------------------------
// Cancelamento (+ reembolso opcional)
// ---------------------------------------------------------------------
export const cancelamentoSchema = z.object({
  inscricoes: z.array(z.guid()).min(1).optional(), // vazio = pedido inteiro
  motivo: z.string().trim().min(3).max(500),
  reembolso_centavos: z.number().int().min(0).optional(), // só pedido pago; 0/ausente = sem reembolso
});

export async function cancelarPedido(pedidoId: string, input: z.infer<typeof cancelamentoSchema>, porId: string) {
  const db = supabaseAdmin();
  const { data: antes } = await db.from("pedidos").select("status").eq("id", pedidoId).single();
  if (!antes) throw new OperacaoError("Pedido não encontrado.");
  if (input.reembolso_centavos && antes.status !== "pago") {
    throw new OperacaoError("Reembolso só para pedido pago.");
  }

  const { data, error } = await db
    .rpc("cancelar_inscricoes", {
      p_pedido: pedidoId,
      p_inscricoes: input.inscricoes ?? null,
      p_por: porId,
      p_motivo: input.motivo,
    })
    .single<{ cancelou_pedido: boolean; novo_valor: number }>();
  if (error) {
    if (error.code === "P0001") throw new OperacaoError(error.message);
    throw error;
  }
  await cancelarCobrancasNaAsaas(db, pedidoId);

  let reembolso: Awaited<ReturnType<typeof reembolsar>> | null = null;
  if (input.reembolso_centavos) {
    reembolso = await reembolsar(pedidoId, { valor_centavos: input.reembolso_centavos, motivo: input.motivo }, porId);
  }
  return { pedidoCancelado: data.cancelou_pedido, novoValor: data.novo_valor, reembolso };
}

// ---------------------------------------------------------------------
// Reembolso
// ---------------------------------------------------------------------
export const reembolsoSchema = z.object({
  valor_centavos: z.number().int().positive(),
  motivo: z.string().trim().min(3).max(500),
});

/**
 * Devolve dinheiro: primeiro dos pagamentos Asaas (estorno via API), depois
 * dos manuais (registrado como devolução em mãos). Nunca devolve mais do que entrou.
 * Estorno parcial de parcelamento não existe na Asaas: só total.
 */
export async function reembolsar(pedidoId: string, input: z.infer<typeof reembolsoSchema>, porId: string) {
  const db = supabaseAdmin();
  const [{ data: pagamentos }, { data: anteriores }] = await Promise.all([
    db
      .from("pagamentos")
      .select("id, gateway, valor_centavos, asaas_payment_id, asaas_installment_id")
      .eq("pedido_id", pedidoId)
      .in("status", ["confirmado", "recebido"])
      .order("created_at"),
    db.from("reembolsos").select("pagamento_id, valor_centavos, status").eq("pedido_id", pedidoId).neq("status", "falhou"),
  ]);
  const jaDevolvido = (pid: string) =>
    (anteriores ?? []).filter((r) => r.pagamento_id === pid).reduce((s, r) => s + r.valor_centavos, 0);

  // Parcelas de um mesmo parcelamento contam como um pagamento só
  type Fonte = { pagamentoId: string; gateway: string; disponivel: number; paymentId: string | null; installmentId: string | null };
  const fontes: Fonte[] = [];
  const parcelamentos = new Map<string, Fonte>();
  for (const p of pagamentos ?? []) {
    const disp = p.valor_centavos - jaDevolvido(p.id);
    if (p.asaas_installment_id) {
      const f = parcelamentos.get(p.asaas_installment_id);
      if (f) {
        f.disponivel += disp;
        continue;
      }
      const nova = { pagamentoId: p.id, gateway: p.gateway, disponivel: disp, paymentId: p.asaas_payment_id, installmentId: p.asaas_installment_id };
      parcelamentos.set(p.asaas_installment_id, nova);
      fontes.push(nova);
    } else {
      fontes.push({ pagamentoId: p.id, gateway: p.gateway, disponivel: disp, paymentId: p.asaas_payment_id, installmentId: null });
    }
  }
  fontes.sort((a, b) => (a.gateway === b.gateway ? 0 : a.gateway === "asaas" ? -1 : 1));

  const total = fontes.reduce((s, f) => s + Math.max(f.disponivel, 0), 0);
  if (input.valor_centavos > total) throw new OperacaoError(`Só há ${(total / 100).toFixed(2)} reembolsáveis neste pedido.`);

  let falta = input.valor_centavos;
  const feitos: { id: string; gateway: string; valor: number; status: string; erro?: string }[] = [];
  for (const f of fontes) {
    if (falta <= 0) break;
    if (f.disponivel <= 0) continue;
    const valor = Math.min(falta, f.disponivel);
    if (f.installmentId && valor !== f.disponivel) {
      throw new OperacaoError("Parcelamento no cartão só pode ser estornado inteiro. Ajuste o valor ou devolva a diferença em mãos.");
    }

    const { data: r, error } = await db
      .from("reembolsos")
      .insert({
        pedido_id: pedidoId,
        pagamento_id: f.pagamentoId,
        valor_centavos: valor,
        gateway: f.gateway,
        status: f.gateway === "manual" ? "concluido" : "em_andamento",
        concluido_em: f.gateway === "manual" ? new Date().toISOString() : null,
        motivo: input.motivo,
        feito_por: porId,
      })
      .select("id")
      .single();
    if (error) throw error;

    if (f.gateway === "asaas") {
      try {
        if (f.installmentId) await asaas.estornarParcelamento(f.installmentId);
        else await asaas.estornarCobranca(f.paymentId!, centavosParaReais(valor), input.motivo.slice(0, 200));
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        await db.from("reembolsos").update({ status: "falhou", erro: msg }).eq("id", r.id);
        feitos.push({ id: r.id, gateway: f.gateway, valor, status: "falhou", erro: msg });
        await registrar(db, pedidoId, "reembolso", porId, { valor_centavos: valor, gateway: f.gateway, erro: msg });
        throw new OperacaoError(`A Asaas recusou o estorno: ${msg}`);
      }
    }
    feitos.push({ id: r.id, gateway: f.gateway, valor, status: f.gateway === "manual" ? "concluido" : "em_andamento" });
    await registrar(db, pedidoId, "reembolso", porId, { valor_centavos: valor, gateway: f.gateway, motivo: input.motivo });
    falta -= valor;
  }

  // Devolveu tudo que entrou e não sobrou inscrição ativa: pedido fica como reembolsado
  const saldo = await saldoDoPedido(db, pedidoId);
  if (saldo.pago - saldo.reembolsado <= 0) {
    const { count } = await db.from("inscricoes").select("id", { count: "exact", head: true }).eq("pedido_id", pedidoId).neq("status", "cancelada");
    if (!count) await db.from("pedidos").update({ status: "reembolsado", requer_atencao: null }).eq("id", pedidoId);
  }
  return feitos;
}

// ---------------------------------------------------------------------
// Transferência de inscrição para outra pessoa
// ---------------------------------------------------------------------
export const transferenciaSchema = z.object({
  nome: z.string().trim().min(3),
  cpf: z
    .string()
    .transform((s) => s.replace(/\D/g, ""))
    .refine(cpfValido, "CPF inválido")
    .optional(),
  data_nascimento: z.iso.date(),
  sexo: z.enum(["M", "F"]),
  motivo: z.string().trim().max(500).optional(),
});

/**
 * Passa a vaga para outra pessoa, mantendo pedido, valor e código.
 * A nova pessoa tem que caber no mesmo tipo de ingresso (idade); menor
 * precisa de autorização nova (registrada no check-in ou pela equipe).
 */
export async function transferirInscricao(inscricaoId: string, input: z.infer<typeof transferenciaSchema>, porId: string) {
  const db = supabaseAdmin();
  const { data: insc } = await db
    .from("inscricoes")
    .select("id, status, pedido_id, evento_id, pessoa_id, tipo_ingresso_id, tipos_ingresso(nome, idade_min, idade_max), eventos(inicio, idade_maioridade)")
    .eq("id", inscricaoId)
    .single();
  if (!insc || insc.status === "cancelada") throw new OperacaoError("Inscrição cancelada não pode ser transferida.");

  const tipo = insc.tipos_ingresso as unknown as { nome: string; idade_min: number | null; idade_max: number | null };
  const ev = insc.eventos as unknown as { inicio: string | null; idade_maioridade: number };
  const idade = idadeEm(input.data_nascimento, refIdade(ev.inicio));
  if ((tipo.idade_min != null && idade < tipo.idade_min) || (tipo.idade_max != null && idade > tipo.idade_max)) {
    throw new OperacaoError(`${input.nome} tem ${idade} anos e não se encaixa em "${tipo.nome}". Cancele e faça nova inscrição.`);
  }
  if (idade >= ev.idade_maioridade && !input.cpf) throw new OperacaoError("CPF obrigatório para maior de idade.");

  const novaPessoa = await upsertPessoa(db, { nome: input.nome, cpf: input.cpf, data_nascimento: input.data_nascimento, sexo: input.sexo });
  if (novaPessoa === insc.pessoa_id) throw new OperacaoError("É a mesma pessoa.");

  const { error } = await db
    .from("inscricoes")
    .update({ pessoa_id: novaPessoa, quarto_id: null, codigo: crypto.randomUUID().replace(/-/g, "") })
    .eq("id", inscricaoId);
  if (error) {
    if (error.code === "23505") throw new OperacaoError(`${input.nome} já está inscrito(a) neste evento.`);
    throw error;
  }
  // Autorização e check-in eram da pessoa anterior
  await db.from("autorizacoes_menor").delete().eq("inscricao_id", inscricaoId);
  await db.from("checkins").delete().eq("inscricao_id", inscricaoId);

  await registrar(db, insc.pedido_id, "transferencia", porId, {
    inscricao_id: inscricaoId,
    de: insc.pessoa_id,
    para: novaPessoa,
    motivo: input.motivo,
  });
  return { pessoaId: novaPessoa, menor: idade < ev.idade_maioridade };
}
