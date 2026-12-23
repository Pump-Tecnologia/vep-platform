import { Suspense } from "react";
import { Abas } from "@/components/abas";
import { alcanceEstudos } from "@/lib/celulas/acesso";
import { exigirArea } from "@/lib/painel";

export default function CelulasLayout({ children }: LayoutProps<"/painel/celulas">) {
  return (
    <>
      <Suspense fallback={<div className="h-10" />}><Secoes /></Suspense>
      {children}
    </>
  );
}

async function Secoes() {
  const { u } = await exigirArea("celulas");
  const base = "/painel/celulas";
  return (
    <Abas
      abas={[
        { href: base, nome: "Células", exata: true },
        { href: `${base}/redes`, nome: "Redes" },
        { href: `${base}/lideres`, nome: "Líderes em treinamento" },
        { href: `${base}/consolidacao`, nome: "Consolidação" },
        ...((await alcanceEstudos(u)).pode ? [{ href: `${base}/estudos`, nome: "Estudos" }] : []),
      ]}
    />
  );
}
