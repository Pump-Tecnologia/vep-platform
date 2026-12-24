import { diaDe } from "@/lib/datas";

export const brl = (centavos: number) =>
  (centavos / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export const dataBR = (iso: string) =>
  new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "short", timeZone: "America/Sao_Paulo" });

/** Nomes de tela pros códigos do banco. */
export const ORIGEM: Record<string, string> = { importacao: "Planilha", balcao: "Balcão", online: "Site" };
export const FORMA: Record<string, string> = { PIX: "PIX", BOLETO: "Boleto", CREDIT_CARD: "Cartão", DINHEIRO: "Dinheiro", MAQUININHA: "Maquininha", ISENTO: "Isento" };
export const decimal = (n: number | null) => (n == null ? "–" : Number(n).toLocaleString("pt-BR"));

const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
/** "6 a 9 de fev 2027", "30 de set a 3 de out 2027". Recebe AAAA-MM-DD. */
/** Datas de um evento no painel. */
export const periodoDoEvento = (e: { inicio: string | null; fim: string | null }) => (e.inicio && e.fim ? periodo(diaDe(e.inicio), diaDe(e.fim)) : "data a definir");
export function periodo(de: string, ate: string) {
  const [a, m, d] = de.split("-").map(Number);
  const [a2, m2, d2] = ate.split("-").map(Number);
  const fim = `${d2} de ${MESES[m2 - 1]} ${a2}`;
  if (de === ate) return fim;
  if (a === a2 && m === m2) return `${d} a ${fim}`;
  return `${d} de ${MESES[m - 1]}${a === a2 ? "" : ` ${a}`} a ${fim}`;
}

/** "Conferência Profética 2027" vira "conferencia-profetica-2027". */
export const slugify = (s: string) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80);
/** Link de conversa no WhatsApp. */
export const linkWhats = (telefone: string) => `https://wa.me/${/^55\d{10,11}$/.test(telefone) ? telefone : `55${telefone}`}`;
/** "06/02, 05:00" */
export const dataHora = (iso: string) => new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });
