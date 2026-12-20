"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

export function AutoRefresh({ segundos }: { segundos: number }) {
  const router = useRouter();
  useEffect(() => {
    const t = setInterval(() => router.refresh(), segundos * 1000);
    return () => clearInterval(t);
  }, [router, segundos]);
  return null;
}

export function CopiarPix({ codigo }: { codigo: string }) {
  const [copiado, setCopiado] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        await navigator.clipboard.writeText(codigo);
        setCopiado(true);
        setTimeout(() => setCopiado(false), 2500);
      }}
      className="w-full rounded-lg border border-slate-900 py-3 font-semibold"
    >
      {copiado ? "Copiado!" : "Copiar PIX copia e cola"}
    </button>
  );
}

const ROTULO: Record<string, string> = { PIX: "PIX", BOLETO: "Boleto", CREDIT_CARD: "Cartão" };

/** Gera nova cobrança (PIX venceu ou quer trocar a forma de pagamento). */
export function NovaCobranca({ pedidoId, formaAtual }: { pedidoId: string; formaAtual: string | null }) {
  const router = useRouter();
  const [enviando, setEnviando] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const formas = Object.keys(ROTULO).filter((f) => f !== formaAtual);

  async function gerar(forma: string) {
    setEnviando(forma);
    setErro(null);
    const res = await fetch(`/api/pedidos/${pedidoId}/cobranca`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ forma }),
    });
    setEnviando(null);
    if (!res.ok) {
      setErro(((await res.json().catch(() => null)) as { error?: string } | null)?.error ?? "Não deu certo, tente de novo.");
      return;
    }
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-2">
      {formaAtual && <p className="text-sm text-slate-500">Prefere pagar de outro jeito?</p>}
      <div className="flex gap-2">
        {formas.map((f) => (
          <button
            key={f}
            type="button"
            disabled={!!enviando}
            onClick={() => gerar(f)}
            className="flex-1 rounded-lg border border-slate-300 py-2.5 text-sm font-semibold disabled:opacity-50"
          >
            {enviando === f ? "Gerando…" : ROTULO[f]}
          </button>
        ))}
      </div>
      {erro && <p className="text-sm text-red-700">{erro}</p>}
    </div>
  );
}
