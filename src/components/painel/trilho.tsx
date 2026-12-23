"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ICONE_ESPACO, type EspacoId } from "@/components/ui";
import { Icone } from "@/components/icone";

export type ItemTrilho = { href: string; nome: string; espaco: EspacoId | "evento"; n?: number };

/** Uma cor e um ícone por frente. No computador abre os nomes ao passar o mouse; no celular vira a barra de baixo. */
export function Trilho({ itens, topo, base }: { itens: ItemTrilho[]; topo: React.ReactNode; base: React.ReactNode }) {
  const caminho = usePathname();
  const dentro = (h: string) => caminho === h || caminho.startsWith(h + "/");
  // O evento com lugar próprio ganha do item geral "Eventos"
  const atual = itens.filter((i) => (i.href === "/painel" ? caminho === i.href : dentro(i.href))).sort((a, b) => b.href.length - a.href.length)[0]?.href;
  return (
    <div className="trilho-vaga">
      <nav className="trilho" aria-label="Frentes">
        {itens.slice(0, 1).map(item)}
        {topo}
        {itens.slice(1).map(item)}
        <div className="empurra flex-1" />
        {base}
      </nav>
    </div>
  );

  function item(i: ItemTrilho) {
    return (
      <Link key={i.href} href={i.href} data-espaco={i.espaco} className="trilho-item" aria-label={i.n ? `${i.nome}, ${i.n} pendências` : i.nome} aria-current={i.href === atual ? "page" : undefined}>
        <span className="bloco"><Icone nome={i.espaco === "evento" ? "evento" : ICONE_ESPACO[i.espaco]} cheio className="h-6 w-6" /></span>
        <span className="nome">{i.nome}</span>
        {!!i.n && <b>{i.n > 99 ? "99+" : i.n}</b>}
      </Link>
    );
  }
}
