import "server-only";
import { brl } from "@/lib/format";

/**
 * Textos da régua de pagamento. O n8n só envia o que recebe pronto,
 * então trocar texto é aqui (ou, no futuro, por igreja no banco).
 */
export interface DadosMensagem {
  nome: string;
  evento: string;
  valor_centavos: number;
  link: string;
  expira_em: string | null;
}

const primeiroNome = (n: string) => n.trim().split(/\s+/)[0];
const dataHora = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "America/Sao_Paulo",
  });

export const MODELOS: Record<string, (d: DadosMensagem) => string> = {
  pagamento_lembrete: (d) =>
    `Oi, ${primeiroNome(d.nome)}! Sua inscrição no ${d.evento} está reservada, falta só o pagamento de ${brl(d.valor_centavos)}. ` +
    `Pra finalizar é só abrir: ${d.link}`,
  // Botão "Lembrar" da central do evento
  pagamento_lembrete_manual: (d) =>
    `Oi, ${primeiroNome(d.nome)}! Passando pra lembrar da sua inscrição no ${d.evento}: falta o pagamento de ${brl(d.valor_centavos)}. ` +
    `É só abrir: ${d.link}`,
  pagamento_ultimo_aviso: (d) =>
    `${primeiroNome(d.nome)}, sua vaga no ${d.evento} fica reservada só até ${d.expira_em ? dataHora(d.expira_em) : "hoje"}. ` +
    `Depois disso ela volta pra venda. Se o PIX venceu, gere outro pelo link: ${d.link}`,
};

export function appUrl() {
  return (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
}
