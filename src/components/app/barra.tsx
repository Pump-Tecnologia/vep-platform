"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const ITENS = [
  { href: "/app", nome: "Início", tambem: ["/app/ingressos"] },
  { href: "/app/celula", nome: "Célula", tambem: ["/app/estudos"] },
  { href: "/app/escala", nome: "Escala", tambem: ["/app/disponibilidade", "/app/compromissos", "/app/musicas"] },
  { href: "/app/escola", nome: "Escola", tambem: [] },
  { href: "/app/perfil", nome: "Perfil", tambem: [] },
];

/** Barra de baixo do app. Só o que é da própria pessoa: gestão fica no painel. */
export function Barra() {
  const caminho = usePathname();
  const dentro = (h: string) => caminho === h || caminho.startsWith(h + "/");
  return (
    <nav aria-label="App" className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)]">
      <ul className="mx-auto flex max-w-xl">
        {ITENS.map((i) => {
          const ativo = (i.href === "/app" ? caminho === i.href : dentro(i.href)) || i.tambem.some(dentro);
          return (
            <li key={i.href} className="flex-1">
              <Link href={i.href} aria-current={ativo ? "page" : undefined} className={`block py-3.5 text-center text-sm ${ativo ? "font-semibold" : "text-slate-500"}`}>
                {i.nome}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
