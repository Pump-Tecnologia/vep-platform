"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icone, type NomeIcone } from "@/components/icone";

const ITENS: { href: string; nome: string; icone: NomeIcone; tambem: string[] }[] = [
  { href: "/app", nome: "Início", icone: "inicio", tambem: ["/app/ingressos"] },
  { href: "/app/celula", nome: "Célula", icone: "celulas", tambem: ["/app/estudos"] },
  { href: "/app/escala", nome: "Escala", icone: "escala", tambem: ["/app/disponibilidade", "/app/compromissos", "/app/musicas"] },
  { href: "/app/escola", nome: "Escola", icone: "escola", tambem: [] },
  { href: "/app/perfil", nome: "Perfil", icone: "perfil", tambem: [] },
];

/** Barra de baixo do app. Só o que é da própria pessoa: gestão fica no painel. */
export function Barra() {
  const caminho = usePathname();
  const dentro = (h: string) => caminho === h || caminho.startsWith(h + "/");
  return (
    <nav aria-label="App" className="barra-app">
      {ITENS.map((i) => {
        const ativo = (i.href === "/app" ? caminho === i.href : dentro(i.href)) || i.tambem.some(dentro);
        return (
          <Link key={i.href} href={i.href} aria-label={i.nome} aria-current={ativo ? "page" : undefined} data-dica={ativo ? undefined : i.nome}>
            <Icone nome={i.icone} cheio={ativo} className="h-6 w-6" />
            {ativo && <span>{i.nome}</span>}
          </Link>
        );
      })}
    </nav>
  );
}
