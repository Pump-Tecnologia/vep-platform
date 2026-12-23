"use client";

import { Acao } from "@/components/acao";
import { useState } from "react";
import { useRouter } from "next/navigation";
import type { ProdutoCatalogo } from "@/lib/loja/tipos";
import { brl } from "@/lib/format";
import { GradeProdutos, ResumoCarrinho, input, label, lerErro, useCarrinho } from "../carrinho";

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
          <div className="fixed inset-x-0 bottom-0 p-4">
            <Acao type="button" onClick={() => setEtapa("checkout")} icone="carrinho" rotulo={`Finalizar, ${c.itens} ${c.itens === 1 ? "item" : "itens"}`} className="acao-grande mx-auto !flex max-w-xl">{brl(c.total)}</Acao>
          </div>
        )}
      </div>
    );
  }

  return (
    <form onSubmit={finalizar} className="flex flex-col gap-4">
      <Acao type="button" onClick={() => setEtapa("catalogo")} icone="voltar" rotulo="Continuar comprando" tom="suave" />
      <ResumoCarrinho c={c} />
      <fieldset className="flex flex-col gap-3 rounded-xl superficie p-4">
        <legend className="contents"><span className="block text-lg font-semibold">Seus dados</span></legend>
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
      <fieldset className="flex flex-col gap-2 rounded-xl superficie p-4">
        <legend className="contents"><span className="block text-lg font-semibold">Pagamento</span></legend>
        {(Object.keys(FORMAS) as (keyof typeof FORMAS)[]).map((f) => (
          <label key={f} className="flex items-center gap-2">
            <input type="radio" name="forma" checked={forma === f} onChange={() => setForma(f)} />
            {FORMAS[f]}
          </label>
        ))}
        <p className="text-xs text-suave">
          Os itens ficam reservados por {forma === "BOLETO" ? "3 dias" : "24 horas"} esperando o pagamento.
        </p>
      </fieldset>
      {erro && <p className="rounded-lg bg-erro-leve p-3 text-erro">{erro}</p>}
      <Acao type="submit" disabled={enviando || !c.itens} icone="confirmar" rotulo={`Pagar ${brl(c.total)}`} className="acao-grande">{brl(c.total)}</Acao>
    </form>
  );
}
