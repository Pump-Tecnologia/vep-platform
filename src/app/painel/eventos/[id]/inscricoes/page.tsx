import { Suspense } from "react";
import { Acao } from "@/components/acao";
import { Icone } from "@/components/icone";
import { Carregando } from "@/components/ui";
import { eventoDoPainel } from "@/lib/evento-painel";
import { rosterDoEvento } from "@/lib/roster";
import { TabelaInscricoes } from "./tabela";

export const metadata = { title: "Inscrições" };

export default function InscricoesPage({ params }: PageProps<"/painel/eventos/[id]/inscricoes">) {
  return <Suspense fallback={<Carregando />}><Inscricoes params={params} /></Suspense>;
}

async function Inscricoes({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { p } = await eventoDoPainel(id, ["eventos.ver", "eventos.editar"]);
  const itens = await rosterDoEvento(id);
  // Sem acesso a pedido, o valor nem sai do servidor
  const veValor = p(["financeiro.ver", "eventos.vender"]);
  return (
    <TabelaInscricoes itens={veValor ? itens : itens.map((i) => ({ ...i, valor_centavos: 0 }))} abrePedido={veValor}>
      {p("eventos.vender") && <Acao href={`/painel/eventos/${id}/balcao`} icone="mais" rotulo="Nova inscrição" />}
      {p("eventos.editar") && <Acao href={`/painel/eventos/${id}/importar`} icone="importar" rotulo="Importar planilha" tom="suave" />}
      {p(["eventos.editar", "financeiro.ver"]) && <a href={`/api/painel/eventos/${id}/export`} className="acao acao-suave" aria-label="Baixar planilha" data-dica="Baixar planilha"><Icone nome="baixar" /></a>}
    </TabelaInscricoes>
  );
}
