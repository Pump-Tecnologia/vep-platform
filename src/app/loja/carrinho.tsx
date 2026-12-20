"use client";

import { useMemo, useState } from "react";
import { CATEGORIAS, disponivel, type Categoria, type ProdutoCatalogo, type VariacaoCatalogo } from "@/lib/loja/tipos";
import { brl } from "@/lib/format";

export const input =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-base outline-none focus:border-slate-900";
export const label = "flex flex-col gap-1 text-sm font-medium text-slate-700";
export const botao = "rounded-xl bg-slate-900 py-4 text-lg font-semibold text-white disabled:opacity-60";

export interface LinhaCarrinho {
  produto: ProdutoCatalogo;
  variacao: VariacaoCatalogo;
  quantidade: number;
}

/** Carrinho em memória. Limita pela quantidade em estoque (encomenda não tem limite). */
export function useCarrinho(produtos: ProdutoCatalogo[]) {
  const [qtds, setQtds] = useState<Record<string, number>>({});

  const linhas = useMemo(() => {
    const out: LinhaCarrinho[] = [];
    for (const p of produtos)
      for (const v of p.variacoes) if (qtds[v.id]) out.push({ produto: p, variacao: v, quantidade: qtds[v.id] });
    return out;
  }, [produtos, qtds]);

  const total = linhas.reduce((s, l) => s + l.variacao.valor_centavos * l.quantidade, 0);
  const itens = linhas.reduce((s, l) => s + l.quantidade, 0);

  function maximo(p: ProdutoCatalogo, v: VariacaoCatalogo) {
    return p.sob_encomenda ? 50 : Math.min(50, v.estoque);
  }

  function alterar(p: ProdutoCatalogo, v: VariacaoCatalogo, delta: number) {
    setQtds((q) => {
      const n = Math.max(0, Math.min(maximo(p, v), (q[v.id] ?? 0) + delta));
      const resto = { ...q };
      delete resto[v.id];
      return n ? { ...resto, [v.id]: n } : resto;
    });
  }

  return {
    linhas,
    total,
    itens,
    qtd: (v: VariacaoCatalogo) => qtds[v.id] ?? 0,
    alterar,
    maximo,
    limpar: () => setQtds({}),
    payload: () => linhas.map((l) => ({ variacao_id: l.variacao.id, quantidade: l.quantidade })),
  };
}

export type Carrinho = ReturnType<typeof useCarrinho>;

function Quantidade({ c, p, v }: { c: Carrinho; p: ProdutoCatalogo; v: VariacaoCatalogo }) {
  const q = c.qtd(v);
  const ok = disponivel(p, v);
  if (!ok) return <span className="text-sm text-slate-400">Esgotado</span>;
  return (
    <span className="flex items-center gap-2">
      {q > 0 && (
        <>
          <button type="button" aria-label={`Tirar ${p.nome} ${v.nome}`} onClick={() => c.alterar(p, v, -1)} className="h-9 w-9 rounded-full border border-slate-300 text-lg">
            −
          </button>
          <span className="w-6 text-center font-semibold">{q}</span>
        </>
      )}
      <button
        type="button"
        aria-label={`Adicionar ${p.nome} ${v.nome}`}
        disabled={q >= c.maximo(p, v)}
        onClick={() => c.alterar(p, v, 1)}
        className="h-9 w-9 rounded-full bg-slate-900 text-lg text-white disabled:opacity-30"
      >
        +
      </button>
    </span>
  );
}

/** Grade de produtos agrupada por categoria, com +/− por variação. */
export function GradeProdutos({ produtos, c, mostrarEstoque = false }: { produtos: ProdutoCatalogo[]; c: Carrinho; mostrarEstoque?: boolean }) {
  const [filtro, setFiltro] = useState<Categoria | "todas">("todas");
  const categorias = [...new Set(produtos.map((p) => p.categoria))];
  const visiveis = filtro === "todas" ? produtos : produtos.filter((p) => p.categoria === filtro);

  return (
    <div className="flex flex-col gap-3">
      {categorias.length > 1 && (
        <div className="flex gap-2 overflow-x-auto pb-1">
          {(["todas", ...categorias] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setFiltro(k)}
              className={`shrink-0 rounded-full border px-3 py-1.5 text-sm ${filtro === k ? "border-slate-900 bg-slate-900 text-white" : "border-slate-300 bg-white"}`}
            >
              {k === "todas" ? "Tudo" : CATEGORIAS[k]}
            </button>
          ))}
        </div>
      )}
      {visiveis.map((p) => (
        <article key={p.id} className="flex gap-3 rounded-xl border border-slate-200 bg-white p-3">
          {p.foto_url && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={p.foto_url} alt="" width={88} height={88} className="h-22 w-22 shrink-0 rounded-lg object-cover" />
          )}
          <div className="flex flex-1 flex-col gap-2">
            <div>
              <h3 className="font-semibold">{p.nome}</h3>
              {p.sob_encomenda && (
                <p className="text-xs font-medium text-amber-700">
                  Sob encomenda{p.encomenda_ate ? ` · pedidos até ${new Date(p.encomenda_ate).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}` : ""}
                </p>
              )}
              {p.descricao && <p className="text-sm text-slate-600">{p.descricao}</p>}
            </div>
            <ul className="flex flex-col gap-1.5">
              {p.variacoes.map((v) => (
                <li key={v.id} className="flex items-center justify-between gap-2">
                  <span className="text-sm">
                    <span className="font-medium">{v.nome}</span> · {brl(v.valor_centavos)}
                    {mostrarEstoque && !p.sob_encomenda && <span className="text-slate-400"> · {v.estoque} em estoque</span>}
                  </span>
                  <Quantidade c={c} p={p} v={v} />
                </li>
              ))}
            </ul>
          </div>
        </article>
      ))}
      {!visiveis.length && <p className="text-slate-500">Nenhum produto por aqui ainda.</p>}
    </div>
  );
}

export function ResumoCarrinho({ c }: { c: Carrinho }) {
  if (!c.linhas.length) return null;
  return (
    <section className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-white p-4">
      <h2 className="text-lg font-semibold">Seu carrinho</h2>
      <ul className="flex flex-col gap-1 text-sm">
        {c.linhas.map((l) => (
          <li key={l.variacao.id} className="flex justify-between gap-2">
            <span>
              {l.quantidade}× {l.produto.nome} ({l.variacao.nome})
            </span>
            <span>{brl(l.variacao.valor_centavos * l.quantidade)}</span>
          </li>
        ))}
      </ul>
      <p className="flex justify-between border-t border-slate-200 pt-2 font-semibold">
        <span>Total</span>
        <span>{brl(c.total)}</span>
      </p>
    </section>
  );
}

/** Mostra erro da API ("error" + campos do zod) de forma legível. */
export async function lerErro(res: Response) {
  const j = await res.json().catch(() => null);
  const campos = j?.campos?.fieldErrors ? Object.keys(j.campos.fieldErrors).join(", ") : "";
  return `${j?.error ?? "Erro inesperado"}${campos ? ` (${campos})` : ""}`;
}
