import Link from "next/link";

/** Peças visuais compartilhadas pelo painel e pelo app. O layout final troca aqui. */

export const botao = "rounded-lg bg-slate-900 px-3 py-2 text-sm font-medium text-white disabled:opacity-60";
export const botaoSec = "rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium";
export const campo = "rounded-lg border border-slate-300 bg-white px-3 py-2 text-base";

/** Título da tela. children = ações à direita. */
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

export function Numero({ rotulo, valor, alerta, href }: { rotulo: string; valor: string | number; alerta?: boolean; href?: string }) {
  const corpo = (
    <>
      <div className="text-xs text-slate-500">{rotulo}</div>
      <div className={`text-lg font-semibold ${alerta ? "text-red-700" : ""}`}>{valor}</div>
    </>
  );
  const classe = `block rounded-xl border p-3 ${alerta ? "border-red-200 bg-red-50" : "border-slate-200 bg-white"}`;
  return href ? <Link href={href} className={`${classe} hover:border-slate-400`}>{corpo}</Link> : <div className={classe}>{corpo}</div>;
}

export function Vazio({ children }: { children: React.ReactNode }) {
  return <p className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">{children}</p>;
}

export const Carregando = () => <p className="text-slate-500">Carregando…</p>;

/** Tabela do painel: rola de lado no celular em vez de espremer. */
export function Tabela({ colunas, children }: { colunas: string[]; children: React.ReactNode }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
      <table className="w-full min-w-[36rem] text-sm">
        <thead className="border-b border-slate-200 text-left text-slate-500">
          <tr>
            {colunas.map((c) => (
              <th key={c} className="px-3 py-2 font-medium">{c}</th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 [&_td]:px-3 [&_td]:py-2">{children}</tbody>
      </table>
    </div>
  );
}
