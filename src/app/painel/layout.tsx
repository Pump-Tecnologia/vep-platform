import { Suspense } from "react";
import Link from "next/link";
import { MENU } from "@/components/painel/menu";
import { Navegacao } from "@/components/painel/navegacao";
import { SeletorIgreja } from "@/components/painel/seletor-igreja";
import { exigirPainel, igrejasDoPainel } from "@/lib/painel";
import { PRODUTO } from "@/lib/produto";

export const metadata = { title: { default: "Painel", template: `%s | Painel ${PRODUTO.nome}` } };

/** Casca do painel. Cada página confere a própria permissão: o menu só esconde. */
export default function PainelLayout({ children }: LayoutProps<"/painel">) {
  return (
    <div className="flex min-h-dvh flex-1 flex-col">
      <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-slate-200 bg-white px-4">
        <Link href="/painel" className="flex-1 truncate font-semibold">{PRODUTO.nome}<span className="hidden sm:inline"> · Painel</span></Link>
        <Suspense fallback={null}><Topo /></Suspense>
      </header>
      <div className="flex flex-1 flex-col md:flex-row md:items-start">
        <Suspense fallback={<div className="hidden md:block md:w-52" />}><Menu /></Suspense>
        <main className="mx-auto flex w-full min-w-0 max-w-6xl flex-1 flex-col gap-4 p-4 md:p-6">{children}</main>
      </div>
    </div>
  );
}

async function Topo() {
  const { u } = await exigirPainel();
  const { lista, atual } = await igrejasDoPainel(u);
  return (
    <>
      {lista.length > 1 && <SeletorIgreja igrejas={lista} atual={atual?.id ?? null} />}
      <Link href="/app" className="shrink-0 text-sm text-slate-600 underline-offset-2 hover:underline">Ir pro app</Link>
    </>
  );
}

async function Menu() {
  const { areas } = await exigirPainel();
  const itens = MENU.filter((m) => areas.has(m.area)).map(({ href, nome }) => ({ href, nome }));
  return <Navegacao itens={[{ href: "/painel", nome: "Visão geral" }, ...itens]} />;
}
