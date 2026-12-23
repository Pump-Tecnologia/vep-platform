import { Suspense } from "react";
import type { Aba } from "@/components/abas";
import { Espaco, Faixa, FaixaVazia } from "@/components/ui";
import { alcanceEstudos } from "@/lib/celulas/acesso";
import { exigirArea } from "@/lib/painel";

export default function CelulasLayout({ children }: LayoutProps<"/painel/celulas">) {
  return (
    <Espaco area="celulas">
      <Suspense fallback={<FaixaVazia />}><Topo /></Suspense>
      <div className="miolo">{children}</div>
    </Espaco>
  );
}

async function Topo() {
  const { u } = await exigirArea("celulas");
  const base = "/painel/celulas";
  const abas: Aba[] = [
    { href: base, nome: "Células", exata: true },
    { href: `${base}/redes`, nome: "Redes" },
    { href: `${base}/lideres`, nome: "Líderes em treinamento" },
    { href: `${base}/consolidacao`, nome: "Consolidação" },
  ];
  if ((await alcanceEstudos(u)).pode) abas.push({ href: `${base}/estudos`, nome: "Estudos" });
  return <Faixa titulo="Células" abas={abas} />;
}
