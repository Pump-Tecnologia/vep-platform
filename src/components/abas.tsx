"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icone, type NomeIcone } from "./icone";

export type Aba = { href: string; nome: string; icone: NomeIcone; exata?: boolean; n?: number };

/** Seções dentro de uma frente. Só a aberta mostra o nome; as outras são ícone. */
export function Abas({ abas }: { abas: Aba[] }) {
  const caminho = usePathname();
  if (abas.length < 2) return null;
  return (
    <nav className="abas" aria-label="Seções">
      {abas.map((a) => {
        const ativa = a.exata ? caminho === a.href : caminho === a.href || caminho.startsWith(a.href + "/");
        return (
          <Link key={a.href} href={a.href} aria-label={a.n ? `${a.nome} (${a.n})` : a.nome} aria-current={ativa ? "page" : undefined} data-dica={ativa ? undefined : a.nome}>
            <Icone nome={a.icone} cheio={ativa} />
            {ativa && <span>{a.nome}</span>}
            {!!a.n && <b>{a.n}</b>}
          </Link>
        );
      })}
    </nav>
  );
}
