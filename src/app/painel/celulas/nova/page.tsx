import { Carregando } from "@/components/ui";
import { Suspense } from "react";
import { exigirLogin } from "@/lib/auth";
import { estruturasGeridas } from "@/lib/celulas/acesso";
import { Cabecalho } from "@/modulos/celulas/ui";
import { FormNovaCelula } from "@/modulos/celulas/formularios";

export const metadata = { title: "Nova célula" };

export default function NovaCelulaPage() {
  return (
    <>
      <Cabecalho titulo="Nova célula" voltar="/painel/celulas" />
      <Suspense fallback={<Carregando />}>
        <Conteudo />
      </Suspense>
    </>
  );
}

async function Conteudo() {
  const estruturas = await estruturasGeridas(await exigirLogin());
  if (!estruturas.length) return <p className="text-suave">Só pastores de rede, supervisores e a secretaria criam células.</p>;
  return <div className="max-w-xl"><FormNovaCelula estruturas={estruturas} /></div>;
}
