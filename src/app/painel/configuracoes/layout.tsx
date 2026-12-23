import { Suspense } from "react";
import { Espaco, Faixa, FaixaVazia } from "@/components/ui";
import { exigirArea } from "@/lib/painel";
import { SECOES_CONFIG } from "./secoes";

export default function ConfigLayout({ children }: LayoutProps<"/painel/configuracoes">) {
  return (
    <Espaco area="config">
      <Suspense fallback={<FaixaVazia />}><Topo /></Suspense>
      <div className="miolo">{children}</div>
    </Espaco>
  );
}

async function Topo() {
  const { u } = await exigirArea("config");
  return <Faixa titulo="Configurações" arte="config" abas={SECOES_CONFIG(u.permissoes)} />;
}
