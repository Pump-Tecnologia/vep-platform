export { Cabecalho, Cartao, botao, botaoSec, campo } from "@/components/ui";

export const FUSO = "America/Sao_Paulo";

export const quando = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: FUSO });

export const diaBR = (d: string) => new Date(d + "T12:00:00-03:00").toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", timeZone: FUSO });

/** Horário atual (fora do render para o lint de pureza; as páginas são dinâmicas). */
export const agoraIso = () => new Date().toISOString();

const cores: Record<string, string> = {
  pendente: "bg-amber-100 text-amber-800",
  confirmado: "bg-emerald-100 text-emerald-800",
  recusado: "bg-red-100 text-red-800",
  rascunho: "bg-slate-100 text-slate-700",
  publicada: "bg-emerald-100 text-emerald-800",
  enviado: "bg-amber-100 text-amber-800",
  aprovado: "bg-emerald-100 text-emerald-800",
  em_teste: "bg-amber-100 text-amber-800",
  ativo: "bg-emerald-100 text-emerald-800",
  afastado: "bg-slate-100 text-slate-700",
  saiu: "bg-slate-100 text-slate-500",
};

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

export function Selo({ s }: { s: string }) {
  return <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${cores[s] ?? "bg-slate-100 text-slate-700"}`}>{rotulo(s)}</span>;
}


export const DIAS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
