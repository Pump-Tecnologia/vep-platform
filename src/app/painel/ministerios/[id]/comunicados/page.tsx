import { Suspense } from "react";
import { Carregando } from "@/components/ui";
import { ministerioDoPainel } from "@/lib/ministerios/acesso";
import { integrantesDe } from "@/lib/ministerios/integrantes";
import { Escrever } from "@/modulos/comunicados/escrever";
import { Historico } from "@/modulos/comunicados/historico";

export const metadata = { title: "Comunicados" };

export default function ComunicadosPage({ params }: PageProps<"/painel/ministerios/[id]/comunicados">) {
  return <Suspense fallback={<Carregando />}><Tela params={params} /></Suspense>;
}

async function Tela({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await ministerioDoPainel(id, true);
  const gente = (await integrantesDe([id])).filter((g) => g.status !== "afastado");
  return (
    <>
      <Escrever alvo="ministerio" alvoId={id} publicos={[
        { id: "todos", nome: "Todos", n: gente.length },
        { id: "lideres", nome: "Liderança", n: gente.filter((g) => g.papel !== "membro").length },
      ]} />
      <Historico alvo="ministerio" alvoId={id} />
    </>
  );
}
