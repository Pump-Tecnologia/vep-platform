"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Avatar } from "@/components/avatar";
import { Icone } from "@/components/icone";
import { ICONE_ESPACO, type EspacoId } from "@/components/ui";
import { corEvento } from "@/lib/evento-visual";

export type ItemMenu = { href: string; nome: string; espaco: EspacoId; /** Parado esperando alguém. */ n?: number };
export type EventoMenu = { id: string; nome: string; cor: string | null; /** Quanto das vagas já foi, de 0 a 100. Sem limite de vagas = null. */ cheio: number | null };

/** Menu do painel: igreja e busca, frentes, eventos abertos e a pessoa. No celular vira a barra de baixo. */
export function MenuLateral({ itens, eventos, criaEvento, pessoa, topo }: { itens: ItemMenu[]; eventos: EventoMenu[]; criaEvento: boolean; pessoa: string; topo: React.ReactNode }) {
  const caminho = usePathname();
  const dentro = (h: string) => caminho === h || caminho.startsWith(h + "/");
  const evento = eventos.find((e) => dentro(`/painel/eventos/${e.id}`))?.id;
  return (
    <nav className="menu" aria-label="Frentes">
      <div className="menu-casa">{topo}</div>
      {itens.map((i) => (
        <Link
          key={i.href} href={i.href} className="menu-item" aria-label={i.n ? `${i.nome}, ${i.n} pendências` : i.nome}
          aria-current={(i.href === "/painel" ? caminho === i.href : dentro(i.href) && !(evento && i.espaco === "eventos")) ? "page" : undefined}
        >
          <Icone nome={i.espaco === "igreja" ? "inicio" : ICONE_ESPACO[i.espaco]} />
          <span className="nome">{i.nome}</span>
          {!!i.n && <b>{i.n > 99 ? "99+" : i.n}</b>}
        </Link>
      ))}
      {(eventos.length > 0 || criaEvento) && (
        <div className="menu-grupo">Eventos abertos{criaEvento && <Link href="/painel/eventos/novo" aria-label="Novo evento" data-dica="Novo evento"><Icone nome="mais" /></Link>}</div>
      )}
      {eventos.map((e) => (
        <Link key={e.id} href={`/painel/eventos/${e.id}`} data-espaco="evento" style={corEvento(e.cor)} className="menu-item menu-evento" aria-current={e.id === evento ? "page" : undefined}>
          <i className="cor-do-evento" />
          <span className="nome">{e.nome}</span>
          {e.cheio != null && <em>{e.cheio}%</em>}
        </Link>
      ))}
      <Link href="/app" className="menu-item menu-pessoa" aria-label="Ir pro app" data-dica="Ir pro app">
        <Avatar nome={pessoa} />
        <span className="nome">{pessoa.split(" ")[0]}</span>
        <Icone nome="app" />
      </Link>
    </nav>
  );
}
