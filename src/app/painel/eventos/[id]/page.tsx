import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Numero } from "@/components/ui";
import { eventoDaEquipe, exigirPermissao } from "@/lib/auth";
import { pode as podeNa, type Permissao } from "@/lib/permissoes";
import { rosterDoEvento } from "@/lib/roster";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { brl } from "@/lib/format";
import { TabelaInscricoes } from "./tabela";

export const metadata = { title: "Painel do evento" };

export default function PainelPage({ params }: PageProps<"/painel/eventos/[id]">) {
  return (
    <Suspense fallback={<p className="text-slate-500">Carregando painel…</p>}>
      <Painel params={params} />
    </Suspense>
  );
}

async function Painel({ params }: { params: PageProps<"/painel/eventos/[id]">["params"] }) {
  const { id } = await params;
  const evento = await eventoDaEquipe(id);
  if (!evento) notFound();
  const u = await exigirPermissao(["eventos.ver", "eventos.editar", "eventos.vender", "eventos.checkin"], evento.igreja_id);
  const pode = (q: Permissao | Permissao[]) => podeNa(u.permissoes, evento.igreja_id, q);
  // Quem só opera (balcão ou portaria) cai direto na tela dele
  if (!pode(["eventos.ver", "eventos.editar"])) redirect(`/painel/eventos/${id}/${pode("eventos.checkin") ? "checkin" : "balcao"}`);

  const db = supabaseAdmin();
  const [itens, { data: onibus }, { data: pagamentos }, { data: atencao }] = await Promise.all([
    rosterDoEvento(id),
    db.from("onibus").select("id, nome, capacidade").eq("evento_id", id).order("nome"),
    db
      .from("pagamentos")
      .select("valor_centavos, valor_liquido_centavos, status, pedidos!inner(inscricoes!inner(evento_id))")
      .eq("pedidos.inscricoes.evento_id", id)
      .in("status", ["confirmado", "recebido"]),
    db
      .from("pedidos")
      .select("id, requer_atencao, comprador:pessoas!pedidos_comprador_id_fkey(nome), inscricoes!inner(evento_id)")
      .eq("inscricoes.evento_id", id)
      .not("requer_atencao", "is", null)
      .limit(50),
  ]);

  const ativos = itens.filter((i) => i.status !== "cancelada");
  const confirmados = ativos.filter((i) => i.status === "confirmada");
  const pendentes = ativos.filter((i) => i.status === "pendente");
  const presentes = confirmados.filter((i) => i.checkin_em);
  const bruto = (pagamentos ?? []).reduce((s, p) => s + p.valor_centavos, 0);
  const liquido = (pagamentos ?? []).reduce((s, p) => s + (p.valor_liquido_centavos ?? p.valor_centavos), 0);
  const semAutorizacao = confirmados.filter((i) => i.menor && !i.autorizacao).length;

  const kpis = [
    { rotulo: "Confirmados", valor: String(confirmados.length) },
    { rotulo: "Pendentes", valor: String(pendentes.length) },
    { rotulo: "Check-in", valor: `${presentes.length} / ${confirmados.length}` },
    ...(pode("financeiro.ver")
      ? [
          { rotulo: "Recebido (bruto)", valor: brl(bruto) },
          { rotulo: "Líquido", valor: brl(liquido) },
        ]
      : []),
  ];

  // Sem acesso a pedido, o valor nem sai do servidor
  const veValor = pode(["financeiro.ver", "eventos.vender"]);

  return (
    <div className="flex flex-col gap-6">
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {kpis.map((k) => <Numero key={k.rotulo} {...k} />)}
      </section>

      {semAutorizacao > 0 && (
        <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
          {semAutorizacao} menor(es) confirmado(s) sem autorização do responsável. Coletar na chegada.
        </p>
      )}

      {!!onibus?.length && (
        <section className="flex flex-col gap-2">
          <h2 className="font-semibold">Ônibus</h2>
          <div className="grid gap-2 sm:grid-cols-3">
            {onibus.map((o) => {
              const n = ativos.filter((i) => i.onibus === o.nome).length;
              return (
                <div key={o.id} className="rounded-xl border border-slate-200 bg-white p-3">
                  <p className="font-medium">{o.nome}</p>
                  <p className={`text-sm ${n >= o.capacidade ? "text-red-600" : "text-slate-500"}`}>
                    {n} / {o.capacidade} lugares
                  </p>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {pode("financeiro.ver") && (atencao ?? []).length > 0 && (
        <section className="rounded-xl bg-red-50 p-4 text-sm text-red-800">
          <p className="font-semibold">Pedidos que precisam de atenção</p>
          {(atencao ?? []).map((p) => (
            <Link key={p.id} href={`/painel/financeiro/pedidos/${p.id}`} className="block underline">
              {(p.comprador as unknown as { nome: string }).nome}: {p.requer_atencao}
            </Link>
          ))}
        </section>
      )}
      {pode(["eventos.editar", "financeiro.ver"]) && (
        <a href={`/api/painel/eventos/${id}/export`} className="self-end text-sm text-slate-600 underline">Exportar planilha (CSV)</a>
      )}
      <TabelaInscricoes itens={veValor ? itens : itens.map((i) => ({ ...i, valor_centavos: 0 }))} abrePedido={veValor} />
    </div>
  );
}
