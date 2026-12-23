import { Acao } from "@/components/acao";
import { Carregando, Faixa, Numero, Numeros } from "@/components/ui";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { exigirPermissao } from "@/lib/auth";
import { pode as podeNa, type Permissao } from "@/lib/permissoes";
import { carregarPedido } from "@/lib/pedidos/operacao";
import { brl, FORMA, ORIGEM } from "@/lib/format";
import { AcoesPedido } from "./acoes";

export const metadata = { title: "Pedido" };

const quando = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });

export default function PedidoAdminPage({ params }: PageProps<"/painel/financeiro/pedidos/[id]">) {
  return (
    <Suspense fallback={<Carregando />}>
      <Pedido params={params} />
    </Suspense>
  );
}

async function Pedido({ params }: { params: PageProps<"/painel/financeiro/pedidos/[id]">["params"] }) {
  const { id } = await params;
  const pedido = await carregarPedido(id);
  if (!pedido) notFound();
  const u = await exigirPermissao(["financeiro.ver", "eventos.vender", "loja.vender"], pedido.igreja_id);
  const pode = (q: Permissao) => podeNa(u.permissoes, pedido.igreja_id, q);
  const eventoId = pedido.inscricoes[0]?.evento_id;

  return (
    <>
      <Faixa
        titulo={pedido.comprador.nome}
        sobre={
          <>
            {pedido.status}, {(ORIGEM[pedido.origem] ?? pedido.origem).toLowerCase()}, {quando(pedido.created_at)}
            {pedido.status === "pendente" && pedido.expira_em && `, expira ${quando(pedido.expira_em)}`}
            {pedido.comprador.telefone && `, ${pedido.comprador.telefone}`}
          </>
        }
        voltar={pode("financeiro.ver") ? "/painel/financeiro" : eventoId ? `/painel/eventos/${eventoId}` : `/painel/loja/${pedido.igreja_id}`}
      >
        {eventoId && <Acao href={`/painel/eventos/${eventoId}`} icone="evento" rotulo="Ver o evento" tom="faixa" />}
      </Faixa>
      {pedido.requer_atencao && <p className="mt-2 rounded-lg bg-erro-leve p-3 text-sm text-erro">{pedido.requer_atencao}</p>}

      <Numeros>
        {[
          ["Valor", pedido.saldo.valor],
          ["Pago", pedido.saldo.pago],
          ["Reembolsado", pedido.saldo.reembolsado],
          [pedido.saldo.saldo < 0 ? "Crédito" : "Saldo", Math.abs(pedido.saldo.saldo)],
        ].map(([r, v]) => <Numero key={r} rotulo={r as string} valor={brl(v as number)} />)}
      </Numeros>

      <AcoesPedido
        pedido={pedido}
        pode={{
          baixa: pode("financeiro.baixar"),
          cobranca: pode("financeiro.baixar"),
          cancelar: pode("financeiro.cancelar"),
          reembolsar: pode("financeiro.reembolsar"),
          transferir: pode("eventos.editar"),
        }}
      />

      <section className="flex flex-col gap-2">
        <h2 className="font-semibold">Pagamentos</h2>
        <ul className="rounded-xl superficie p-2">
          {pedido.pagamentos.map((p) => (
            <li key={p.id} className="flex flex-wrap justify-between gap-2 p-3">
              <span>
                {FORMA[p.forma] ?? p.forma}
                {p.parcelas > 1 && ` ${p.parcelas}x`} · {p.gateway} · {p.status}
                {p.observacao && <span className="block text-xs text-suave">{p.observacao}</span>}
              </span>
              <span>
                {brl(p.valor_centavos)} · {quando(p.pago_em ?? p.created_at)}
              </span>
            </li>
          ))}
          {pedido.reembolsos.map((r) => (
            <li key={r.id} className="flex flex-wrap justify-between gap-2 p-3 text-erro">
              <span>
                Reembolso · {r.gateway} · {r.status} · {r.motivo}
                {r.erro && <span className="block text-xs">{r.erro}</span>}
              </span>
              <span>
                -{brl(r.valor_centavos)} · {quando(r.created_at)}
              </span>
            </li>
          ))}
          {!pedido.pagamentos.length && <li className="p-3 text-suave">Nenhum pagamento.</li>}
        </ul>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="font-semibold">Histórico</h2>
        <ul className="flex flex-col gap-1 text-sm text-suave">
          {[...pedido.historico_pedido]
            .sort((a, b) => b.created_at.localeCompare(a.created_at))
            .map((h) => (
              <li key={h.id}>
                {quando(h.created_at)} · {h.acao.replaceAll("_", " ")}
                {h.feito_por ? "" : " (sistema)"}
                {typeof h.detalhes.motivo === "string" && ` · ${h.detalhes.motivo}`}
              </li>
            ))}
          {!pedido.historico_pedido.length && <li>Nada ainda.</li>}
        </ul>
      </section>
    </>
  );
}
