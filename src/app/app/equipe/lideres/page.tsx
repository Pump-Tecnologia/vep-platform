import { Suspense } from "react";
import { notFound } from "next/navigation";
import { Tela } from "@/components/app/tela";
import { Cabecalho, Carregando } from "@/components/ui";
import { gruposGeridos } from "@/lib/app/equipe";
import { exigirLogin } from "@/lib/auth";
import { ListaGrupos } from "./lista";

export const metadata = { title: "Líderes" };

export default function LideresPage() {
  return <Suspense fallback={<Carregando />}><Lideres /></Suspense>;
}

async function Lideres() {
  const grupos = await gruposGeridos(await exigirLogin());
  if (!grupos.length) notFound();
  return (
    <Tela area="celulas">
      <Cabecalho titulo="Líderes" arte="lider" voltar="/app/equipe" />
      <ListaGrupos grupos={grupos} />
    </Tela>
  );
}
