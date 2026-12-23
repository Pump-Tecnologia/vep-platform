import { Suspense } from "react";
import { Imprimir } from "@/components/imprimir";
import { Carregando, Vazio } from "@/components/ui";
import { dataHora } from "@/lib/format";
import { eventoDoPainel } from "@/lib/evento-painel";
import { rosterDoEvento, type ItemRoster } from "@/lib/roster";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const metadata = { title: "Transporte e refeições" };

export default function LogisticaPage({ params }: PageProps<"/painel/eventos/[id]/logistica">) {
  return <Suspense fallback={<Carregando />}><Tela params={params} /></Suspense>;
}

async function Tela({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { evento } = await eventoDoPainel(id, ["eventos.ver", "eventos.editar"]);
  const [itens, { data: onibus }] = await Promise.all([
    rosterDoEvento(id),
    supabaseAdmin().from("onibus").select("id, nome, cidade_saida, local_saida, saida_em, capacidade").eq("evento_id", id).order("saida_em").order("nome"),
  ]);
  const ativos = itens.filter((i) => i.status !== "cancelada").sort((a, b) => a.nome.localeCompare(b.nome));
  const semOnibus = ativos.filter((i) => !i.onibus);
  const restricoes = ativos.filter((i) => i.restricoes?.trim());
  return (
    <div className="central">
      <div>
        {evento.tem_onibus && !!onibus?.length ? onibus.map((o) => {
          const l = ativos.filter((i) => i.onibus === o.nome);
          return (
            <Lista key={o.id} titulo={o.nome} sobre={[o.saida_em && dataHora(o.saida_em), o.local_saida ?? o.cidade_saida].filter(Boolean).join(", ")} n={`${l.length}/${o.capacidade}`} parte={l.length / o.capacidade} pessoas={l} />
          );
        }) : <Vazio>Sem ônibus neste evento.</Vazio>}
        {evento.tem_onibus && semOnibus.length > 0 && <Lista titulo="Por conta própria" n={String(semOnibus.length)} pessoas={semOnibus} />}
      </div>
      <aside>
        <Imprimir rotulo="Imprimir listas" />
        <section className="lado">
          <h2>Restrições alimentares<span>{restricoes.length}</span></h2>
          <ul className="flex flex-col gap-3">
            {restricoes.map((i) => <li key={i.id}><span className="block font-medium">{i.nome}</span><span className="block text-sm text-suave">{i.restricoes}</span></li>)}
          </ul>
        </section>
      </aside>
    </div>
  );
}

function Lista({ titulo, sobre, n, parte, pessoas }: { titulo: string; sobre?: string; n: string; parte?: number; pessoas: ItemRoster[] }) {
  return (
    <details className="superficie rounded-2xl px-5 py-4">
      <summary className="flex cursor-pointer items-center gap-4">
        <span className="min-w-0 flex-1">
          <span className="block text-lg font-semibold">{titulo}</span>
          {sobre && <span className="block text-sm text-suave">{sobre}</span>}
          {parte != null && <span className="medidor mt-2 max-w-64"><i style={{ width: `${Math.min(100, parte * 100)}%` }} /></span>}
        </span>
        <strong className="text-2xl text-cor">{n}</strong>
      </summary>
      <ul className="mt-4 grid gap-x-8 gap-y-2 sm:grid-cols-2">
        {pessoas.map((i) => <li key={i.id} className="flex justify-between gap-3"><span>{i.nome}</span><span className="text-sm text-suave">{i.status === "pendente" ? "pendente" : i.telefone}</span></li>)}
      </ul>
    </details>
  );
}
