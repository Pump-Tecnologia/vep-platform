import "./painel.css";
import type { Viewport } from "next";
import { Suspense } from "react";
import type { Achado } from "./busca";
import { Busca } from "@/components/painel/busca";
import { MENU } from "@/components/painel/menu";
import { MenuLateral, type ItemMenu } from "@/components/painel/menu-lateral";
import { SeletorIgreja } from "@/components/painel/seletor-igreja";
import { exigirPainel, igrejasDoPainel } from "@/lib/painel";
import { pendencias, proximosEventos } from "@/lib/pendencias";
import { igrejasCom, type Permissao } from "@/lib/permissoes";
import { PRODUTO } from "@/lib/produto";

export const viewport: Viewport = { themeColor: "#ffffff", viewportFit: "cover" };
export const metadata = { title: { default: "Painel", template: `%s | Painel ${PRODUTO.nome}` } };

/** Casca do painel: o menu e, ao lado, a frente aberta. Cada página confere a própria permissão: o menu só esconde. */
export default function PainelLayout({ children }: LayoutProps<"/painel">) {
  return (
    <div className="painel" data-espaco="igreja">
      <Suspense fallback={<div className="menu" />}><Frentes /></Suspense>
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
  const itens: ItemMenu[] = [
    { href: "/painel", nome: "Início", espaco: "igreja" },
    ...MENU.filter((m) => areas.has(m.area)).map((m): ItemMenu => ({ href: m.href, nome: m.nome, espaco: m.area, n: conta(m.area) })),
  ];
  const destinos: Achado[] = [
    ...eventos.map((e): Achado => ({ espaco: "evento", nome: e.nome, href: `/painel/eventos/${e.id}`, cor: e.cor, icone: e.icone })),
    ...itens.slice(1).map((i): Achado => ({ espaco: i.espaco, nome: i.nome, href: i.href })),
    ...CRIAR.filter(([p]) => igrejasCom(u.permissoes, p).length).map(([, d]) => d),
  ];
  return (
    <MenuLateral
      itens={itens}
      eventos={eventos.map((e) => ({ id: e.id, nome: e.nome, cor: e.cor, cheio: e.inscreve && e.vagas ? Math.round((e.confirmados / e.vagas) * 100) : null }))}
      criaEvento={igrejasCom(u.permissoes, "eventos.editar").length > 0}
      pessoa={u.nome}
      topo={<><SeletorIgreja igrejas={lista} atual={atual?.id ?? null} /><Busca destinos={destinos} /></>}
    />
  );
}
