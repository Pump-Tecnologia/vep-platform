import { Suspense } from "react";
import { notFound } from "next/navigation";
import { CapaEvento } from "@/components/app/capa";
import { Compartilhar } from "@/components/app/compartilhar";
import { Lotes } from "@/components/app/lotes";
import { Carregando, Espaco } from "@/components/ui";
import { antesDeComprar } from "@/lib/app/eventos";
import { opcoesDoEvento } from "@/lib/evento-opcoes";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { InscricaoForm } from "./inscricao-form";
import "@/app/app/app.css";

export default function EventoPage({ params }: PageProps<"/e/[slug]">) {
  return (
    <Suspense fallback={<Espaco area="evento" estreito><Carregando /></Espaco>}>
      <Evento params={params} />
    </Suspense>
  );
}

async function Evento({ params }: { params: PageProps<"/e/[slug]">["params"] }) {
  const { slug } = await params;
  const { data: evento } = await supabaseAdmin()
    .from("eventos")
    .select("id, slug, nome, descricao, local, inicio, fim, max_parcelas, idade_maioridade, exige_autorizacao_menor, tem_onibus, tem_hospedagem, alojamentos, tem_inscricao, cor, capa_url, status")
    .eq("slug", slug)
    .in("status", ["publicado", "encerrado"])
    .maybeSingle();
  if (!evento) notFound();
  const vende = evento.status === "publicado" && evento.tem_inscricao;
  const [{ lote, opcoes }, antes] = await Promise.all([opcoesDoEvento(evento), vende ? antesDeComprar(slug) : null]);

  return (
    <Espaco area="evento" cor={evento.cor} estreito>
      <header className="faixa"><div className="faixa-topo"><h1 className="sr-only">{evento.nome}</h1><div className="faixa-acoes ml-auto"><Compartilhar titulo={evento.nome} caminho={`/e/${evento.slug}`} /></div></div></header>
      <CapaEvento e={evento} />
      {antes && <Lotes lotes={antes.lotes} />}
      {evento.descricao && <p className="bloco whitespace-pre-line">{evento.descricao}</p>}
      {vende && lote && <InscricaoForm opcoes={opcoes} />}
      {evento.tem_inscricao && !lote && !antes?.lotes.some((l) => l.situacao === "futuro") && <p className="bloco font-semibold">Inscrições encerradas</p>}
    </Espaco>
  );
}
