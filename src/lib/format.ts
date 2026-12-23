export const brl = (centavos: number) =>
  (centavos / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export const dataBR = (iso: string) =>
  new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "short", timeZone: "America/Sao_Paulo" });

/** Nomes de tela pros códigos do banco. */
export const ORIGEM: Record<string, string> = { importacao: "Planilha", balcao: "Balcão", online: "Site" };
export const FORMA: Record<string, string> = { PIX: "PIX", BOLETO: "Boleto", CREDIT_CARD: "Cartão", DINHEIRO: "Dinheiro", MAQUININHA: "Maquininha", ISENTO: "Isento" };
export const decimal = (n: number | null) => (n == null ? "–" : Number(n).toLocaleString("pt-BR"));
