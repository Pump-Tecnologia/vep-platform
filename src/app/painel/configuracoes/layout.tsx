import { Suspense } from "react";
import { Abas } from "@/components/abas";
import { Cabecalho } from "@/components/ui";
import { exigirArea } from "@/lib/painel";
import { SECOES_CONFIG } from "./secoes";

export default function ConfigLayout({ children }: LayoutProps<"/painel/configuracoes">) {
  return (
    <>
      <Cabecalho titulo="Configurações" />
      <Suspense fallback={<div className="h-10" />}><Secoes /></Suspense>
      {children}
    </>
  );
}

async function Secoes() {
  const { u } = await exigirArea("config");
  return <Abas abas={SECOES_CONFIG(u.permissoes)} />;
}
