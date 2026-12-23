import { Suspense } from "react";
import Link from "next/link";
import type { Achado } from "./busca";
import { Icone } from "@/components/icone";
import { Busca } from "@/components/painel/busca";
import { MENU } from "@/components/painel/menu";
import { SeletorIgreja } from "@/components/painel/seletor-igreja";
import { Trilho, type ItemTrilho } from "@/components/painel/trilho";
import { exigirPainel, igrejasDoPainel } from "@/lib/painel";
import { pendencias, proximosEventos } from "@/lib/pendencias";
import { igrejasCom, type Permissao } from "@/lib/permissoes";
import { PRODUTO } from "@/lib/produto";

export const metadata = { title: { default: "Painel", template: `%s | Painel ${PRODUTO.nome}` } };

/** Casca do painel: o trilho das frentes e, ao lado, a frente aberta. Cada página confere a própria permissão: o trilho só esconde. */
export default function PainelLayout({ children }: LayoutProps<"/painel">) {
  return (
    <div className="painel" data-espaco="igreja">
      <Suspense fallback={<div className="trilho-vaga"><div className="trilho" /></div>}><Frentes /></Suspense>
      {children}
    </div>
  );
}

const CRIAR: [Permissao, Achado][] = [
  ["pessoas.editar", { espaco: "pessoas", nome: "Nova pessoa", href: "/painel/pessoas/nova" }],
  ["celulas.editar", { espaco: "celulas", nome: "Nova célula", href: "/painel/celulas/nova" }],
  ["eventos.editar", { espaco: "eventos", nome: "Novo evento", href: "/painel/eventos/novo" }],
];

async function Frentes() {
  const { u, areas } = await exigirPainel();
  const [{ lista, atual }, fila, eventos] = await Promise.all([igrejasDoPainel(u), pendencias(u), areas.has("eventos") ? proximosEventos(u) : []]);
  const conta = (a: string) => fila.filter((p) => p.area === a).reduce((s, p) => s + p.n, 0);
  const itens: ItemTrilho[] = [
    { href: "/painel", nome: "Visão geral", espaco: "igreja" },
    ...eventos.map((e): ItemTrilho => ({ href: `/painel/eventos/${e.id}`, nome: e.nome, espaco: "evento", cor: e.cor, icone: e.icone })),
    ...MENU.filter((m) => areas.has(m.area)).map((m): ItemTrilho => ({ href: m.href, nome: m.nome, espaco: m.area, n: conta(m.area) })),
  ];
  const destinos: Achado[] = [
    ...itens.slice(1).map((i): Achado => ({ espaco: i.espaco, nome: i.nome, href: i.href, cor: i.cor, icone: i.icone })),
    ...CRIAR.filter(([p]) => igrejasCom(u.permissoes, p).length).map(([, d]) => d),
  ];
  return (
    <Trilho
      itens={itens}
      topo={<Busca destinos={destinos} />}
      base={
        <>
          {lista.length > 1 && <SeletorIgreja igrejas={lista} atual={atual?.id ?? null} />}
          <Link href="/app" className="trilho-item" aria-label="Ir pro app">
            <span className="bloco"><Icone nome="app" className="h-6 w-6" /></span>
            <span className="nome">Ir pro app</span>
          </Link>
        </>
      }
    />
  );
}
