"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export type Aba = { href: string; nome: string; exata?: boolean };

/** Navegação dentro de uma área (ou de um evento, ministério, loja). */
export function Abas({ abas }: { abas: Aba[] }) {
  const caminho = usePathname();
  if (abas.length < 2) return null;
  return (
    <nav className="flex gap-1 overflow-x-auto border-b border-slate-200 text-sm" aria-label="Seções">
      {abas.map((a) => {
        const ativa = a.exata ? caminho === a.href : caminho === a.href || caminho.startsWith(a.href + "/");
        return (
          <Link
            key={a.href}
            href={a.href}
            aria-current={ativa ? "page" : undefined}
            className={`whitespace-nowrap border-b-2 px-3 py-2 ${ativa ? "border-slate-900 font-semibold" : "border-transparent text-slate-500 hover:text-slate-900"}`}
          >
            {a.nome}
          </Link>
        );
      })}
    </nav>
  );
}
