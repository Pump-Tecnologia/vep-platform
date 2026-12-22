"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

type Item = { href: string; nome: string };

/** Menu lateral no computador; no celular vira um botão que abre a lista. */
export function Navegacao({ itens }: { itens: Item[] }) {
  const caminho = usePathname();
  const [aberto, setAberto] = useState(false);
  const ativo = (href: string) => (href === "/painel" ? caminho === href : caminho === href || caminho.startsWith(href + "/"));
  const atual = itens.find((i) => ativo(i.href));
  return (
    <>
      <button
        type="button"
        onClick={() => setAberto((a) => !a)}
        aria-expanded={aberto}
        aria-controls="menu-painel"
        className="flex w-full items-center justify-between border-b border-slate-200 bg-white px-4 py-3 text-sm font-medium md:hidden"
      >
        {atual?.nome ?? "Menu"}
        <span aria-hidden>{aberto ? "✕" : "☰"}</span>
      </button>
      <nav
        id="menu-painel"
        aria-label="Áreas do painel"
        className={`${aberto ? "flex" : "hidden"} flex-col gap-0.5 border-b border-slate-200 bg-white p-2 text-sm md:sticky md:top-14 md:flex md:h-[calc(100dvh-3.5rem)] md:w-52 md:shrink-0 md:overflow-y-auto md:border-b-0 md:border-r md:p-3`}
      >
        {itens.map((i) => (
          <Link
            key={i.href}
            href={i.href}
            onClick={() => setAberto(false)}
            aria-current={ativo(i.href) ? "page" : undefined}
            className={`rounded-lg px-3 py-2 ${ativo(i.href) ? "bg-slate-900 font-medium text-white" : "text-slate-700 hover:bg-slate-100"}`}
          >
            {i.nome}
          </Link>
        ))}
      </nav>
    </>
  );
}
