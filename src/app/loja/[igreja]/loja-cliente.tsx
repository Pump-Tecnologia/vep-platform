"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { ProdutoCatalogo } from "@/lib/loja/tipos";
import { brl } from "@/lib/format";
import { GradeProdutos, ResumoCarrinho, botao, input, label, lerErro, useCarrinho } from "../carrinho";

const FORMAS = { PIX: "PIX", CREDIT_CARD: "Cartão de crédito", BOLETO: "Boleto" } as const;

export function LojaCliente({ igrejaSlug, produtos }: { igrejaSlug: string; produtos: ProdutoCatalogo[] }) {
  const router = useRouter();
  const c = useCarrinho(produtos);
  const [etapa, setEtapa] = useState<"catalogo" | "checkout">("catalogo");
  const [comprador, setComprador] = useState({ nome: "", cpf: "", telefone: "", email: "" });
  const [forma, setForma] = useState<keyof typeof FORMAS>("PIX");
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function finalizar(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    setEnviando(true);
    try {
      const res = await fetch("/api/loja/pedidos", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          igreja_slug: igrejaSlug,
          comprador: { ...comprador, email: comprador.email || null },
          itens: c.payload(),
          forma,
        }),
      });
      if (!res.ok) throw new Error(await lerErro(res));
      const { pedidoId } = await res.json();
      router.push(`/loja/pedido/${pedidoId}`);
    } catch (err) {
      setErro(err instanceof Error ? err.message : String(err));
      setEnviando(false);
    }
  }

  if (etapa === "catalogo") {
    return (
      <div className="flex flex-col gap-4 pb-24">
        <GradeProdutos produtos={produtos} c={c} />
        {c.itens > 0 && (
          <div className="fixed inset-x-0 bottom-0 border-t border-slate-200 bg-white p-3">
            <button type="button" onClick={() => setEtapa("checkout")} className={`${botao} mx-auto block w-full max-w-xl`}>
              Finalizar · {c.itens} {c.itens === 1 ? "item" : "itens"} · {brl(c.total)}
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <form onSubmit={finalizar} className="flex flex-col gap-4">
      <button type="button" onClick={() => setEtapa("catalogo")} className="self-start text-sm text-slate-500">
        ← Continuar comprando
      </button>
      <ResumoCarrinho c={c} />
      <fieldset className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <legend className="px-1 text-lg font-semibold">Seus dados</legend>
        <label className={label}>
          Nome completo
          <input className={input} required value={comprador.nome} onChange={(e) => setComprador({ ...comprador, nome: e.target.value })} />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className={label}>
            CPF
            <input className={input} required inputMode="numeric" value={comprador.cpf} onChange={(e) => setComprador({ ...comprador, cpf: e.target.value })} />
          </label>
          <label className={label}>
            WhatsApp
            <input className={input} required inputMode="tel" value={comprador.telefone} onChange={(e) => setComprador({ ...comprador, telefone: e.target.value })} />
          </label>
        </div>
        <label className={label}>
          E-mail (opcional)
          <input className={input} type="email" value={comprador.email} onChange={(e) => setComprador({ ...comprador, email: e.target.value })} />
        </label>
      </fieldset>
      <fieldset className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-white p-4">
        <legend className="px-1 text-lg font-semibold">Pagamento</legend>
        {(Object.keys(FORMAS) as (keyof typeof FORMAS)[]).map((f) => (
          <label key={f} className="flex items-center gap-2">
            <input type="radio" name="forma" checked={forma === f} onChange={() => setForma(f)} />
            {FORMAS[f]}
          </label>
        ))}
        <p className="text-xs text-slate-500">
          Os itens ficam reservados por {forma === "BOLETO" ? "3 dias" : "24 horas"} esperando o pagamento.
        </p>
      </fieldset>
      {erro && <p className="rounded-lg bg-red-50 p-3 text-red-800">{erro}</p>}
      <button type="submit" disabled={enviando || !c.itens} className={botao}>
        {enviando ? "Gerando pagamento…" : `Pagar ${brl(c.total)}`}
      </button>
    </form>
  );
}
