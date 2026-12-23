"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icone, type NomeIcone } from "@/components/icone";

const ITENS: { href: string; nome: string; icone: NomeIcone; tambem: string[] }[] = [
  { href: "/app", nome: "Início", icone: "inicio", tambem: ["/app/avisos"] },
  { href: "/app/agenda", nome: "Agenda", icone: "agenda", tambem: ["/app/escala", "/app/compromissos", "/app/disponibilidade", "/app/musicas"] },
  { href: "/app/eventos", nome: "Eventos", icone: "ingresso", tambem: [] },
  { href: "/app/celula", nome: "Célula", icone: "celulas", tambem: ["/app/estudos"] },
  { href: "/app/mais", nome: "Mais", icone: "mais_opcoes", tambem: ["/app/loja", "/app/escola", "/app/perfil", "/app/familia", "/app/cuidado", "/app/ministerios", "/app/contribuir", "/app/equipe"] },
];

/** Barra de baixo do app. O dia a dia de todo membro; o resto mora em Mais. */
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
