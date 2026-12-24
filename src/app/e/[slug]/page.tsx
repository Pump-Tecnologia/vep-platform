import { Espaco, Faixa, FaixaVazia } from "@/components/ui";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { agoraMs, diasAte } from "@/lib/app/datas";
import { diaDe } from "@/lib/datas";
import { brl, dataBR, periodo } from "@/lib/format";
import { InscricaoForm } from "./inscricao-form";
import { opcoesDoEvento } from "@/lib/evento-opcoes";
import "@/app/app/app.css";

export default function EventoPage({ params }: PageProps<"/e/[slug]">) {
  return (
    <Suspense fallback={<Espaco area="evento" estreito><FaixaVazia /></Espaco>}>
      <Evento params={params} />
    </Suspense>
  );
}

async function Evento({ params }: { params: PageProps<"/e/[slug]">["params"] }) {
  const { slug } = await params;
  const db = supabaseAdmin();

  const { data: evento } = await db
    .from("eventos")
    .select("id, slug, nome, descricao, local, inicio, fim, max_parcelas, idade_maioridade, exige_autorizacao_menor, tem_onibus, tem_inscricao, cor, icone, status")
    .eq("slug", slug)
    .in("status", ["publicado", "encerrado"])
    .maybeSingle();
  if (!evento) notFound();
  // Lote que ainda vai abrir: diz quando, em vez de "encerradas"
  const { data: proximo } = evento.status === "publicado"
    ? await db.from("lotes").select("inicio").eq("evento_id", evento.id).gt("inicio", new Date().toISOString()).order("inicio").limit(1).maybeSingle()
    : { data: null };

  const { lote, opcoes } = await opcoesDoEvento({ ...evento, slug });

  const dias = evento.inicio ? diasAte(evento.inicio, agoraMs()) : 0;
  const aberto = evento.status === "publicado" && evento.tem_inscricao && !!lote;

  return (
    <Espaco area="evento" cor={evento.cor} estreito>
      <Faixa titulo={evento.nome} sobre={[evento.inicio && periodo(diaDe(evento.inicio), diaDe(evento.fim)), evento.local].filter(Boolean).join(", ")} />
      {dias > 0 && <div className="numerao"><strong>{dias}</strong><span>{dias === 1 ? "dia pra" : "dias pra"}<br />começar</span></div>}
      {evento.descricao && <p>{evento.descricao}</p>}

      {aberto ? (
        <>
          <section className="rounded-xl superficie p-4">
            <p className="text-sm font-medium text-suave">
              {lote!.nome}, até {dataBR(lote!.fim)}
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
      ) : evento.tem_inscricao && (
        <p className="rounded-xl bg-atencao-leve p-4 text-atencao">
          {proximo ? `Inscrições a partir de ${new Date(proximo.inicio).toLocaleDateString("pt-BR", { day: "numeric", month: "long", timeZone: "America/Sao_Paulo" })}` : "Inscrições encerradas"}
        </p>
      )}
    </Espaco>
  );
}
