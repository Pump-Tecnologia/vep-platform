import { Espaco, Faixa, FaixaVazia } from "@/components/ui";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { brl, dataBR } from "@/lib/format";
import { InscricaoForm } from "./inscricao-form";
import { opcoesDoEvento } from "@/lib/evento-opcoes";

export default function EventoPage({ params }: PageProps<"/e/[slug]">) {
  return (
    <Espaco area="evento" estreito>
      <Suspense fallback={<FaixaVazia />}>
        <Evento params={params} />
      </Suspense>
    </Espaco>
  );
}

async function Evento({ params }: { params: PageProps<"/e/[slug]">["params"] }) {
  const { slug } = await params;
  const db = supabaseAdmin();

  const { data: evento } = await db
    .from("eventos")
    .select("id, slug, nome, descricao, local, inicio, fim, max_parcelas, idade_maioridade, exige_autorizacao_menor, tem_onibus, status")
    .eq("slug", slug)
    .in("status", ["publicado", "encerrado"])
    .maybeSingle();
  if (!evento) notFound();

  const { lote, opcoes } = await opcoesDoEvento({ ...evento, slug });

  const aberto = evento.status === "publicado" && !!lote;

  return (
    <>
      <Faixa titulo={evento.nome} sobre={`${dataBR(evento.inicio)} a ${dataBR(evento.fim)}${evento.local ? `, ${evento.local}` : ""}`} arte="evento" />
      {evento.descricao && <p className="text-lg">{evento.descricao}</p>}

      {aberto ? (
        <>
          <section className="rounded-xl superficie p-4">
            <p className="text-sm font-medium text-suave">
              {lote!.nome} · até {dataBR(lote!.fim)}
            </p>
            <ul className="mt-2 flex flex-col gap-1">
              {opcoes.tipos.map((t) => (
                <li key={t.id} className="flex justify-between">
                  <span>{t.nome}</span>
                  <span className="font-medium">{t.valor == null ? "-" : t.valor === 0 ? "Isento" : brl(t.valor)}</span>
                </li>
              ))}
            </ul>
          </section>
          <InscricaoForm opcoes={opcoes} />
        </>
      ) : (
        <p className="rounded-xl bg-atencao-leve p-4 text-atencao">
          Inscrições encerradas
        </p>
      )}
    </>
  );
}
