import { Suspense } from "react";
import { notFound } from "next/navigation";
import type { Aba } from "@/components/abas";
import { Acao } from "@/components/acao";
import { Espaco, Faixa, FaixaVazia } from "@/components/ui";
import { eventoDaEquipe, exigirPermissao } from "@/lib/auth";
import { dataBR } from "@/lib/format";
import { pode, type Permissao } from "@/lib/permissoes";

export default function EventoLayout({ children, params }: LayoutProps<"/painel/eventos/[id]">) {
  return (
    <Espaco area="evento">
      <Suspense fallback={<FaixaVazia />}><Topo params={params} /></Suspense>
      <div className="miolo">{children}</div>
    </Espaco>
  );
}

async function Topo({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const evento = await eventoDaEquipe(id);
  if (!evento) notFound();
  const u = await exigirPermissao(["eventos.ver", "eventos.editar", "eventos.vender", "eventos.checkin"], evento.igreja_id);
  const p = (q: Permissao | Permissao[]) => pode(u.permissoes, evento.igreja_id, q);
  const base = `/painel/eventos/${id}`;
  const abas = [
    p(["eventos.ver", "eventos.editar"]) && { href: base, nome: "Inscrições", icone: "ingresso", exata: true },
    p("eventos.vender") && { href: `${base}/balcao`, nome: "Balcão", icone: "balcao" },
    p("eventos.checkin") && { href: `${base}/checkin`, nome: "Check-in", icone: "camera" },
    evento.tem_hospedagem && p("eventos.editar") && { href: `${base}/quartos`, nome: "Quartos", icone: "quartos" },
    p("eventos.editar") && { href: `${base}/importar`, nome: "Importar", icone: "importar" },
    p("eventos.editar") && { href: `${base}/editar`, nome: "Editar", icone: "editar" },
  ].filter(Boolean) as Aba[];
  const situacao = evento.status === "publicado" ? "" : `, ${evento.status}`;
  return (
    <Faixa titulo={evento.nome} sobre={`${dataBR(evento.inicio)}${situacao}`} voltar="/painel/eventos" arte="evento" abas={abas}>
      {evento.status !== "rascunho" && <Acao href={`/e/${evento.slug}`} externo icone="abrir" rotulo="Abrir página de inscrição" tom="faixa" />}
    </Faixa>
  );
}
