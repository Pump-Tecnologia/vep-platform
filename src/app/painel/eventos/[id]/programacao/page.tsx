import { Suspense } from "react";
import { Imprimir } from "@/components/imprimir";
import { Carregando } from "@/components/ui";
import { eventoDoPainel } from "@/lib/evento-painel";
import { diasDo, informacoesDo, programacaoDo } from "@/modulos/eventos/dados";
import { Informacoes } from "@/modulos/eventos/informacoes";
import { Programacao } from "@/modulos/eventos/programacao";

export const metadata = { title: "Programação" };

export default function ProgramacaoPage({ params }: PageProps<"/painel/eventos/[id]/programacao">) {
  return <Suspense fallback={<Carregando />}><Tela params={params} /></Suspense>;
}

async function Tela({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { evento, p } = await eventoDoPainel(id, ["eventos.ver", "eventos.editar"]);
  const edita = p("eventos.editar");
  const [itens, infos] = await Promise.all([programacaoDo(id), informacoesDo(id)]);
  return (
    <div className="central">
      <div><Programacao eventoId={id} dias={diasDo(evento, itens)} itens={itens} edita={edita} /></div>
      <aside>
        <Imprimir rotulo="Imprimir programação" />
        {(["levar", "regra", "contato"] as const).map((t) => <Informacoes key={t} eventoId={id} tipo={t} itens={infos.filter((i) => i.tipo === t)} edita={edita} />)}
      </aside>
    </div>
  );
}
