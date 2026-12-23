import { Suspense } from "react";
import type { Aba } from "@/components/abas";
import { Acao } from "@/components/acao";
import { Espaco, Faixa, FaixaVazia } from "@/components/ui";
import { diaDe } from "@/lib/datas";
import { eventoDoPainel } from "@/lib/evento-painel";
import { iconeEvento } from "@/lib/evento-visual";
import { periodo } from "@/lib/format";

/** Tudo do evento num lugar só: central, inscrições, programação, comunicados, logística e a operação do dia. */
export default function EventoLayout({ children, params }: LayoutProps<"/painel/eventos/[id]">) {
  return <Suspense fallback={<Espaco area="evento"><FaixaVazia /></Espaco>}><Casca params={params}>{children}</Casca></Suspense>;
}

async function Casca({ params, children }: { params: Promise<{ id: string }>; children: React.ReactNode }) {
  const { id } = await params;
  const { evento, p } = await eventoDoPainel(id, ["eventos.ver", "eventos.editar", "eventos.vender", "eventos.checkin"]);
  const base = `/painel/eventos/${id}`;
  const ve = p(["eventos.ver", "eventos.editar"]);
  const edita = p("eventos.editar");
  const inscreve = evento.tem_inscricao;
  const abas = [
    ve && { href: base, nome: "Central", icone: "central", exata: true },
    ve && inscreve && { href: `${base}/inscricoes`, nome: "Inscrições", icone: "ingresso" },
    ve && { href: `${base}/programacao`, nome: "Programação", icone: "programacao" },
    edita && { href: `${base}/comunicados`, nome: "Comunicados", icone: "comunicados" },
    evento.tem_hospedagem && edita && { href: `${base}/quartos`, nome: "Quartos", icone: "quartos" },
    ve && inscreve && { href: `${base}/logistica`, nome: "Transporte e refeições", icone: "logistica" },
    inscreve && p("eventos.vender") && { href: `${base}/balcao`, nome: "Balcão", icone: "balcao" },
    inscreve && p("eventos.checkin") && { href: `${base}/checkin`, nome: "Check-in", icone: "camera" },
    edita && { href: `${base}/editar`, nome: "Editar", icone: "editar" },
  ].filter(Boolean) as Aba[];
  const sobre = [periodo(diaDe(evento.inicio), diaDe(evento.fim)), evento.local, evento.status !== "publicado" && evento.status].filter(Boolean).join(", ");
  return (
    <Espaco area="evento" cor={evento.cor}>
      <Faixa titulo={evento.nome} sobre={sobre} voltar="/painel/eventos" arte={iconeEvento(evento.icone)} abas={abas}>
        {evento.status !== "rascunho" && <Acao href={`/e/${evento.slug}`} externo icone="abrir" rotulo="Abrir página pública" tom="faixa" />}
      </Faixa>
      <div className="miolo">{children}</div>
    </Espaco>
  );
}
