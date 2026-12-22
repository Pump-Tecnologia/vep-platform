import { Suspense } from "react";
import { notFound } from "next/navigation";
import { Abas } from "@/components/abas";
import { Cabecalho } from "@/components/ui";
import { eventoDaEquipe, exigirPermissao } from "@/lib/auth";
import { pode, type Permissao } from "@/lib/permissoes";

export default function EventoLayout({ children, params }: LayoutProps<"/painel/eventos/[id]">) {
  return (
    <>
      <Suspense fallback={<div className="h-20" />}><Topo params={params} /></Suspense>
      {children}
    </>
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
    p(["eventos.ver", "eventos.editar"]) && { href: base, nome: "Inscrições", exata: true },
    p("eventos.vender") && { href: `${base}/balcao`, nome: "Balcão" },
    p("eventos.checkin") && { href: `${base}/checkin`, nome: "Check-in" },
    evento.tem_hospedagem && p("eventos.editar") && { href: `${base}/quartos`, nome: "Quartos" },
    p("eventos.editar") && { href: `${base}/importar`, nome: "Importar" },
    p("eventos.editar") && { href: `${base}/editar`, nome: "Editar" },
  ].filter(Boolean) as { href: string; nome: string; exata?: boolean }[];
  return (
    <>
      <Cabecalho titulo={evento.nome} voltar="/painel/eventos">
        <span className="text-sm text-slate-500">
          {evento.status}
          {evento.status !== "rascunho" && (
            <> · <a href={`/e/${evento.slug}`} target="_blank" rel="noreferrer" className="underline">página de inscrição</a></>
          )}
        </span>
      </Cabecalho>
      <Abas abas={abas} />
    </>
  );
}
