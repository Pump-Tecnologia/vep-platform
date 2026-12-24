export { Cabecalho, Numero } from "@/components/ui";

export const quando = (iso: string, fuso = "America/Sao_Paulo") =>
  new Date(iso).toLocaleString("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: fuso });

/** Horário atual (fora do render para o lint de pureza; as páginas são dinâmicas). */
export const agoraMs = () => Date.now();

export const DIAS_SEMANA = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
export const FUNCAO: Record<string, string> = {
  lider: "Líder",
  lider_treinamento: "Líder em treinamento",
  anfitriao: "Anfitrião",
  membro: "Membro",
  frequentador: "Frequentador",
};
