import { Suspense } from "react";
import { notFound } from "next/navigation";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { brl, dataBR } from "@/lib/format";
import { InscricaoForm } from "./inscricao-form";
import { opcoesDoEvento } from "@/lib/evento-opcoes";

export default function EventoPage({ params }: PageProps<"/e/[slug]">) {
  return (
    <main className="mx-auto w-full max-w-xl flex-1 p-4 sm:p-6">
      <Suspense fallback={<p className="p-6 text-slate-500">Carregando evento…</p>}>
        <Evento params={params} />
      </Suspense>
    </main>
  );
}

async function Evento({ params }: { params: PageProps<"/e/[slug]">["params"] }) {
  const { slug } = await params;
  const db = supabaseAdmin();

  const { data: evento } = await db
    .from("eventos")
    .select("id, slug, nome, descricao, local, inicio, fim, max_parcelas, idade_maioridade, exige_autorizacao_menor, tem_onibus, status, igrejas(nome, organizacoes(nome, logo_url, cor_primaria))")
    .eq("slug", slug)
    .in("status", ["publicado", "encerrado"])
    .maybeSingle();
  if (!evento) notFound();

  const { lote, opcoes } = await opcoesDoEvento({ ...evento, slug });

  const org = (evento.igrejas as unknown as { organizacoes: { nome: string; logo_url: string | null; cor_primaria: string | null } })
    ?.organizacoes;
  const aberto = evento.status === "publicado" && !!lote;

  return (
    <div className="flex flex-col gap-6" style={org?.cor_primaria ? ({ "--marca": org.cor_primaria } as React.CSSProperties) : undefined}>
      {org && (
        <div className="flex items-center gap-2 text-sm font-medium text-slate-600">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {org.logo_url && <img src={org.logo_url} alt="" width={28} height={28} className="rounded" />}
          {org.nome}
        </div>
      )}
      <header className="flex flex-col gap-1">
        <h1 className="text-3xl font-semibold">{evento.nome}</h1>
        <p className="text-slate-600">
          {dataBR(evento.inicio)} a {dataBR(evento.fim)}
          {evento.local ? ` · ${evento.local}` : ""}
        </p>
        {evento.descricao && <p className="mt-2 text-slate-700">{evento.descricao}</p>}
      </header>

      {aberto ? (
        <>
          <section className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-sm font-medium text-slate-500">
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
        <p className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-amber-900">
          Inscrições encerradas no momento.
        </p>
      )}
    </div>
  );
}
