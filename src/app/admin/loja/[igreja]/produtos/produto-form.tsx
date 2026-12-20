"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CATEGORIAS, type Categoria, type ProdutoCatalogo } from "@/lib/loja/tipos";
import { botao, input, label, lerErro } from "@/app/loja/carrinho";

interface LinhaVariacao {
  id?: string;
  nome: string;
  sku: string;
  preco: string; // em reais, como digitado
  estoque: string;
  ativo: boolean;
}

const paraReais = (c: number) => (c / 100).toFixed(2).replace(".", ",");
const paraCentavos = (s: string) => Math.round(Number(s.replace(/\./g, "").replace(",", ".")) * 100);

/** datetime-local (horário de Brasília) <-> ISO */
const paraLocal = (iso: string | null) =>
  iso ? new Date(new Date(iso).getTime() - 3 * 3600e3).toISOString().slice(0, 16) : "";
const paraIso = (local: string) => (local ? `${local}:00-03:00` : null);

export function ProdutoForm({
  igrejaId,
  produto,
  eventos,
}: {
  igrejaId: string;
  produto?: ProdutoCatalogo;
  eventos: { id: string; nome: string }[];
}) {
  const router = useRouter();
  const [dados, setDados] = useState({
    nome: produto?.nome ?? "",
    descricao: produto?.descricao ?? "",
    foto_url: produto?.foto_url ?? "",
    categoria: (produto?.categoria ?? "vestuario") as Categoria,
    sob_encomenda: produto?.sob_encomenda ?? false,
    encomenda_ate: paraLocal(produto?.encomenda_ate ?? null),
    ativo: produto?.ativo ?? true,
    ordem: String(produto?.ordem ?? 0),
    evento_id: produto?.evento_id ?? "",
  });
  const [variacoes, setVariacoes] = useState<LinhaVariacao[]>(
    produto?.variacoes.map((v) => ({
      id: v.id,
      nome: v.nome,
      sku: v.sku ?? "",
      preco: paraReais(v.valor_centavos),
      estoque: String(v.estoque),
      ativo: v.ativo,
    })) ?? [{ nome: "Único", sku: "", preco: "", estoque: "0", ativo: true }],
  );
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  const setVar = (i: number, d: Partial<LinhaVariacao>) =>
    setVariacoes((vs) => vs.map((v, k) => (k === i ? { ...v, ...d } : v)));

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    setSalvando(true);
    try {
      const body = {
        nome: dados.nome,
        descricao: dados.descricao || null,
        foto_url: dados.foto_url || null,
        categoria: dados.categoria,
        sob_encomenda: dados.sob_encomenda,
        encomenda_ate: dados.sob_encomenda ? paraIso(dados.encomenda_ate) : null,
        ativo: dados.ativo,
        ordem: Number(dados.ordem) || 0,
        evento_id: dados.evento_id || null,
        variacoes: variacoes.map((v) => ({
          id: v.id ?? null,
          nome: v.nome,
          sku: v.sku || null,
          valor_centavos: paraCentavos(v.preco),
          estoque: dados.sob_encomenda ? 0 : Number(v.estoque) || 0,
          ativo: v.ativo,
        })),
      };
      if (body.variacoes.some((v) => !Number.isFinite(v.valor_centavos))) throw new Error("Preço inválido");
      const url = produto ? `/api/admin/loja/${igrejaId}/produtos/${produto.id}` : `/api/admin/loja/${igrejaId}/produtos`;
      const res = await fetch(url, {
        method: produto ? "PUT" : "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error(await lerErro(res));
      router.push(`/admin/loja/${igrejaId}`);
      router.refresh();
    } catch (err) {
      setErro(err instanceof Error ? err.message : String(err));
      setSalvando(false);
    }
  }

  return (
    <form onSubmit={salvar} className="flex flex-col gap-4">
      <fieldset className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <label className={label}>
          Nome
          <input className={input} required value={dados.nome} onChange={(e) => setDados({ ...dados, nome: e.target.value })} />
        </label>
        <label className={label}>
          Descrição
          <textarea className={input} rows={2} value={dados.descricao} onChange={(e) => setDados({ ...dados, descricao: e.target.value })} />
        </label>
        <label className={label}>
          Link da foto (opcional)
          <input className={input} type="url" value={dados.foto_url} onChange={(e) => setDados({ ...dados, foto_url: e.target.value })} />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className={label}>
            Categoria
            <select className={input} value={dados.categoria} onChange={(e) => setDados({ ...dados, categoria: e.target.value as Categoria })}>
              {(Object.keys(CATEGORIAS) as Categoria[]).map((k) => (
                <option key={k} value={k}>
                  {CATEGORIAS[k]}
                </option>
              ))}
            </select>
          </label>
          <label className={label}>
            Ordem na vitrine
            <input className={input} inputMode="numeric" value={dados.ordem} onChange={(e) => setDados({ ...dados, ordem: e.target.value })} />
          </label>
        </div>
        {eventos.length > 0 && (
          <label className={label}>
            Vinculado a evento (opcional)
            <select className={input} value={dados.evento_id} onChange={(e) => setDados({ ...dados, evento_id: e.target.value })}>
              <option value="">Nenhum</option>
              {eventos.map((ev) => (
                <option key={ev.id} value={ev.id}>
                  {ev.nome}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={dados.sob_encomenda} onChange={(e) => setDados({ ...dados, sob_encomenda: e.target.checked })} />
          Sob encomenda (pré-venda, sem controle de estoque)
        </label>
        {dados.sob_encomenda && (
          <label className={label}>
            Aceitar pedidos até
            <input className={input} type="datetime-local" value={dados.encomenda_ate} onChange={(e) => setDados({ ...dados, encomenda_ate: e.target.value })} />
          </label>
        )}
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={dados.ativo} onChange={(e) => setDados({ ...dados, ativo: e.target.checked })} />
          Ativo (aparece na loja)
        </label>
      </fieldset>

      <fieldset className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <legend className="px-1 text-lg font-semibold">Variações (tamanho, cor…)</legend>
        <p className="text-xs text-slate-500">Estoque = quantidade disponível agora (pedidos pendentes já foram descontados).</p>
        {variacoes.map((v, i) => (
          <div key={v.id ?? `nova-${i}`} className={`grid grid-cols-[1fr_6rem_5rem_auto] items-end gap-2 ${v.ativo ? "" : "opacity-50"}`}>
            <label className={label}>
              Nome
              <input className={input} required value={v.nome} onChange={(e) => setVar(i, { nome: e.target.value })} />
            </label>
            <label className={label}>
              Preço R$
              <input className={input} required inputMode="decimal" value={v.preco} onChange={(e) => setVar(i, { preco: e.target.value })} />
            </label>
            <label className={label}>
              Estoque
              <input
                className={input}
                inputMode="numeric"
                disabled={dados.sob_encomenda}
                value={dados.sob_encomenda ? "-" : v.estoque}
                onChange={(e) => setVar(i, { estoque: e.target.value })}
              />
            </label>
            <button
              type="button"
              onClick={() => (v.id ? setVar(i, { ativo: !v.ativo }) : setVariacoes((vs) => vs.filter((_, k) => k !== i)))}
              className="h-11 rounded-lg border border-slate-300 px-2 text-sm"
            >
              {v.id ? (v.ativo ? "Desativar" : "Ativar") : "Remover"}
            </button>
          </div>
        ))}
        <button
          type="button"
          onClick={() => setVariacoes((vs) => [...vs, { nome: "", sku: "", preco: vs.at(-1)?.preco ?? "", estoque: "0", ativo: true }])}
          className="self-start text-sm font-semibold underline"
        >
          + Variação
        </button>
      </fieldset>

      {erro && <p className="rounded-lg bg-red-50 p-3 text-red-800">{erro}</p>}
      <button type="submit" disabled={salvando} className={botao}>
        {salvando ? "Salvando…" : "Salvar produto"}
      </button>
    </form>
  );
}
