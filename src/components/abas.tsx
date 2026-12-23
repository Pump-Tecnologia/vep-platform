"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
export type Aba = { href: string; nome: string; exata?: boolean; n?: number };

/** Seções dentro de uma frente. */
export function Abas({ abas }: { abas: Aba[] }) {
  const caminho = usePathname();
  if (abas.length < 2) return null;
  return (
    <nav className="abas" aria-label="Seções">
      {abas.map((a) => {
        const ativa = a.exata ? caminho === a.href : caminho === a.href || caminho.startsWith(a.href + "/");
        return (
          <Link key={a.href} href={a.href} aria-label={a.n ? `${a.nome} (${a.n})` : a.nome} aria-current={ativa ? "page" : undefined} >
            {a.nome}
            {!!a.n && <b>{a.n}</b>}
          </Link>
        );
      })}
    </nav>
  );
}
