"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { MAX_PARCELAS_MAQUININHA, type ProdutoCatalogo } from "@/lib/loja/tipos";
import { brl } from "@/lib/format";
import { GradeProdutos, ResumoCarrinho, botao, input, label, lerErro, useCarrinho } from "@/app/loja/carrinho";

const FORMAS = { DINHEIRO: "Dinheiro", MAQUININHA: "Maquininha", PIX: "PIX (QR na tela)" } as const;
type Forma = keyof typeof FORMAS;

export function PdvCliente({ igrejaId, produtos }: { igrejaId: string; produtos: ProdutoCatalogo[] }) {
  const router = useRouter();
  const c = useCarrinho(produtos);
  const [forma, setForma] = useState<Forma>("DINHEIRO");
  const [identificar, setIdentificar] = useState(false);
  const [comprador, setComprador] = useState({ nome: "", cpf: "", telefone: "" });
  const [entregarAgora, setEntregarAgora] = useState(true);
  const [recebido, setRecebido] = useState("");
  const [parcelas, setParcelas] = useState(1);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  const precisaComprador = identificar || forma === "PIX";
  const recebidoCentavos = Math.round(Number(recebido.replace(",", ".")) * 100) || 0;
  const troco = forma === "DINHEIRO" && recebidoCentavos > c.total ? recebidoCentavos - c.total : 0;

  async function vender(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    setEnviando(true);
    try {
      const res = await fetch(`/api/painel/loja/${igrejaId}/pdv`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          comprador: precisaComprador
            ? { nome: comprador.nome, cpf: comprador.cpf || undefined, telefone: comprador.telefone || undefined }
            : null,
          itens: c.payload(),
          forma,
          parcelas: forma === "MAQUININHA" ? parcelas : 1,
          entregar_agora: entregarAgora,
        }),
      });
      if (!res.ok) throw new Error(await lerErro(res));
      const r = await res.json();
      if (forma === "PIX" || !entregarAgora) {
        router.push(`/loja/pedido/${r.pedidoId}?pdv=${igrejaId}`);
        return;
      }
      setAviso(`Venda ${r.codigo} registrada · ${brl(r.total)}`);
      if (navigator.vibrate) navigator.vibrate(80);
      c.limpar();
      setRecebido("");
      setParcelas(1);
      setComprador({ nome: "", cpf: "", telefone: "" });
      setIdentificar(false);
      router.refresh(); // atualiza estoque na grade
      setTimeout(() => setAviso(null), 4000);
    } catch (err) {
      setErro(err instanceof Error ? err.message : String(err));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <form onSubmit={vender} className="flex flex-col gap-4">
      {aviso && <p className="rounded-lg bg-green-50 p-3 font-medium text-green-800">{aviso} ✓</p>}
      <GradeProdutos produtos={produtos} c={c} mostrarEstoque />
      <ResumoCarrinho c={c} />

      {c.itens > 0 && (
        <>
          <fieldset className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-white p-4">
            <legend className="px-1 text-lg font-semibold">Pagamento</legend>
            <div className="grid grid-cols-3 gap-2">
              {(Object.keys(FORMAS) as Forma[]).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setForma(f)}
                  className={`rounded-lg border px-2 py-3 text-sm font-semibold ${forma === f ? "border-slate-900 bg-slate-900 text-white" : "border-slate-300"}`}
                >
                  {FORMAS[f]}
                </button>
              ))}
            </div>
            {forma === "DINHEIRO" && (
              <label className={label}>
                Recebido (R$) — opcional, pra calcular troco
                <input className={input} inputMode="decimal" value={recebido} onChange={(e) => setRecebido(e.target.value)} />
                {troco > 0 && <span className="text-base font-semibold text-slate-900">Troco: {brl(troco)}</span>}
              </label>
            )}
            {forma === "MAQUININHA" && (
              <label className={label}>
                Parcelas (lançadas na maquininha)
                <select className={input} value={parcelas} onChange={(e) => setParcelas(Number(e.target.value))}>
                  {Array.from({ length: MAX_PARCELAS_MAQUININHA }, (_, i) => i + 1).map((n) => (
                    <option key={n} value={n}>
                      {n === 1 ? "À vista (débito ou crédito 1x)" : `${n}x de ${brl(Math.ceil(c.total / n))}`}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {forma !== "PIX" && (
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={entregarAgora} onChange={(e) => setEntregarAgora(e.target.checked)} />
                Cliente já levou os itens
              </label>
            )}
          </fieldset>

          <fieldset className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4">
            <legend className="px-1 text-lg font-semibold">Comprador</legend>
            {forma !== "PIX" && (
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={identificar} onChange={(e) => setIdentificar(e.target.checked)} />
                Identificar comprador (opcional)
              </label>
            )}
            {precisaComprador && (
              <>
                <label className={label}>
                  Nome
                  <input className={input} required value={comprador.nome} onChange={(e) => setComprador({ ...comprador, nome: e.target.value })} />
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <label className={label}>
                    CPF{forma === "PIX" ? "" : " (opcional)"}
                    <input className={input} required={forma === "PIX"} inputMode="numeric" value={comprador.cpf} onChange={(e) => setComprador({ ...comprador, cpf: e.target.value })} />
                  </label>
                  <label className={label}>
                    WhatsApp (opcional)
                    <input className={input} inputMode="tel" value={comprador.telefone} onChange={(e) => setComprador({ ...comprador, telefone: e.target.value })} />
                  </label>
                </div>
              </>
            )}
          </fieldset>

          {erro && <p className="rounded-lg bg-red-50 p-3 text-red-800">{erro}</p>}
          <button type="submit" disabled={enviando} className={botao}>
            {enviando ? "Registrando…" : forma === "PIX" ? `Gerar PIX de ${brl(c.total)}` : `Confirmar venda · ${brl(c.total)}`}
          </button>
        </>
      )}
    </form>
  );
}
