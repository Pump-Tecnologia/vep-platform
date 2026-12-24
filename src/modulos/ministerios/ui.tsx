import { Icone } from "@/components/icone";
import { Situacao } from "@/components/ui";

export { Cabecalho, Cartao, campo } from "@/components/ui";

export const FUSO = "America/Sao_Paulo";

export const quando = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: FUSO });

export const diaBR = (d: string) => new Date(d + "T12:00:00-03:00").toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", timeZone: FUSO });

/** Horário atual (fora do render para o lint de pureza; as páginas são dinâmicas). */
export const agoraIso = () => new Date().toISOString();

const rotulos: Record<string, string> = {
  pendente: "Pendente",
  confirmado: "Confirmado",
  recusado: "Recusou",
  rascunho: "Rascunho",
  publicada: "Publicada",
  enviado: "Aguardando aprovação",
  aprovado: "Aprovado",
  em_teste: "Em teste",
  ativo: "Ativo",
  afastado: "Afastado",
  saiu: "Saiu",
  culto: "Culto",
  ensaio: "Ensaio",
  evento: "Evento",
  outro: "Outro",
  lider: "Líder",
  auxiliar: "Auxiliar",
  membro: "Membro",
};

export const rotulo = (s: string) => rotulos[s] ?? s;

/** A mesma situação só em ícone, pra lista do app. */
export function Estado({ s }: { s: string }) {
  const [icone, cor] = s === "confirmado" ? (["feito", "text-ok"] as const) : s === "recusado" ? (["fechar", "text-erro"] as const) : (["relogio", "text-atencao"] as const);
  return <span role="img" aria-label={rotulo(s)} data-dica={rotulo(s)} className={cor}><Icone nome={icone} className="h-[22px] w-[22px]" /></span>;
}

export function Selo({ s }: { s: string }) {
  return <Situacao s={s}>{rotulo(s)}</Situacao>;
}


export const DIAS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
