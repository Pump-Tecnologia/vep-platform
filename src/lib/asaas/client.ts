import "server-only";

/**
 * Cliente mínimo da API v3 da Asaas.
 * ASAAS_BASE_URL: https://api-sandbox.asaas.com/v3 (testes) | https://api.asaas.com/v3 (produção)
 */

export type BillingType = "PIX" | "BOLETO" | "CREDIT_CARD" | "UNDEFINED";

export interface AsaasPayment {
  id: string;
  customer: string;
  installment?: string | null;
  status: string;
  billingType: BillingType;
  value: number;
  netValue?: number;
  dueDate: string;
  invoiceUrl?: string;
  externalReference?: string | null;
  paymentDate?: string | null;
  clientPaymentDate?: string | null;
  confirmedDate?: string | null;
  refunds?: { value: number; status?: string }[] | null;
}

export class AsaasError extends Error {
  constructor(
    message: string,
    public status: number,
    public body: unknown,
  ) {
    super(message);
  }
}

function config() {
  const baseUrl = process.env.ASAAS_BASE_URL ?? "https://api-sandbox.asaas.com/v3";
  const apiKey = process.env.ASAAS_API_KEY;
  if (!apiKey) throw new Error("ASAAS_API_KEY não configurada");
  return { baseUrl, apiKey };
}

async function request<T>(method: "GET" | "POST" | "DELETE", path: string, body?: unknown): Promise<T> {
  const { baseUrl, apiKey } = config();
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      "User-Agent": "vep-platform",
      access_token: apiKey,
    },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const msg =
      (data as { errors?: { description?: string }[] } | null)?.errors?.[0]?.description ??
      `Asaas ${method} ${path} falhou (${res.status})`;
    throw new AsaasError(msg, res.status, data);
  }
  return data as T;
}

export const asaas = {
  criarCliente(input: {
    name: string;
    cpfCnpj: string;
    email?: string | null;
    mobilePhone?: string | null;
    externalReference: string;
  }) {
    return request<{ id: string }>("POST", "/customers", {
      ...input,
      notificationDisabled: true, // quem avisa é o app, não a Asaas
    });
  },

  criarCobranca(input: {
    customer: string;
    billingType: BillingType;
    value: number; // em reais
    dueDate: string; // YYYY-MM-DD
    description: string;
    externalReference: string;
    installmentCount?: number;
  }) {
    const { installmentCount, value, ...rest } = input;
    const body =
      installmentCount && installmentCount > 1
        ? { ...rest, installmentCount, totalValue: value }
        : { ...rest, value };
    return request<AsaasPayment>("POST", "/payments", body);
  },

  pixQrCode(paymentId: string) {
    return request<{ encodedImage: string; payload: string; expirationDate: string }>(
      "GET",
      `/payments/${paymentId}/pixQrCode`,
    );
  },

  cancelarCobranca(paymentId: string) {
    return request<{ deleted: boolean }>("DELETE", `/payments/${paymentId}`);
  },

  /** Cancela todas as parcelas em aberto de um parcelamento. */
  cancelarParcelamento(installmentId: string) {
    return request<{ deleted: boolean }>("DELETE", `/installments/${installmentId}`);
  },

  /** Estorno total (sem value) ou parcial de uma cobrança paga. */
  estornarCobranca(paymentId: string, value?: number, description?: string) {
    return request<AsaasPayment>("POST", `/payments/${paymentId}/refund`, { value, description });
  },

  /** Estorno de todas as parcelas pagas de um parcelamento no cartão. */
  estornarParcelamento(installmentId: string) {
    return request<unknown>("POST", `/installments/${installmentId}/refund`, {});
  },
};

export const centavosParaReais = (c: number) => Math.round(c) / 100;
export const reaisParaCentavos = (r: number) => Math.round(r * 100);
