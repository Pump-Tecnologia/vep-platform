import Link from "next/link";

export const FUSO = "America/Sao_Paulo";

export const quando = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: FUSO });

export const diaBR = (d: string) => new Date(d + "T12:00:00-03:00").toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", timeZone: FUSO });

/** Horário atual (fora do render para o lint de pureza; as páginas são dinâmicas). */
export const agoraIso = () => new Date().toISOString();

export function Cabecalho({ titulo, voltar, children }: { titulo: string; voltar?: string; children?: React.ReactNode }) {
  return (
    <header className="flex flex-wrap items-center gap-3">
      {voltar && (
        <Link href={voltar} className="rounded-lg px-2 py-1 text-slate-500 hover:bg-slate-200" aria-label="Voltar">
          ←
        </Link>
      )}
      <h1 className="flex-1 text-xl font-semibold">{titulo}</h1>
      {children}
    </header>
  );
}

export function Cartao({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <section className={`rounded-xl border border-slate-200 bg-white p-4 ${className}`}>{children}</section>;
}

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

export const botao = "rounded-lg bg-slate-900 px-3 py-2 text-sm font-medium text-white disabled:opacity-60";
export const botaoSec = "rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium";
export const campo = "rounded-lg border border-slate-300 bg-white px-3 py-2 text-base";

export const DIAS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
