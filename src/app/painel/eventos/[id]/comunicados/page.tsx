import { Suspense } from "react";
import { Carregando } from "@/components/ui";
import { eventoDoPainel } from "@/lib/evento-painel";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { Escrever } from "@/modulos/comunicados/escrever";
import { Historico } from "@/modulos/comunicados/historico";

export const metadata = { title: "Comunicados" };

export default function ComunicadosPage({ params }: PageProps<"/painel/eventos/[id]/comunicados">) {
  return <Suspense fallback={<Carregando />}><Tela params={params} /></Suspense>;
}

async function Tela({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await eventoDoPainel(id, "eventos.editar");
  const conta = async (status: string) => {
    const { data } = await supabaseAdmin().from("inscricoes").select("pessoa_id, pedidos(comprador_id)").eq("evento_id", id).eq("status", status).limit(5000);
    // Quem comprou recebe também: pai e mãe ficam sabendo do filho
    return new Set((data ?? []).flatMap((i) => [i.pessoa_id, (i.pedidos as unknown as { comprador_id: string }).comprador_id]));
  };
  const [confirmados, pendentes] = await Promise.all([conta("confirmada"), conta("pendente")]);
  return (
    <>
      <Escrever alvo="evento" alvoId={id} publicos={[
        { id: "todos", nome: "Todos", n: new Set([...confirmados, ...pendentes]).size },
        { id: "confirmados", nome: "Confirmados", n: confirmados.size },
        { id: "pendentes", nome: "Pendentes", n: pendentes.size },
      ]} />
      <Historico alvo="evento" alvoId={id} />
    </>
  );
}
