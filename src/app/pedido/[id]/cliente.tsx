"use client";

import { Acao } from "@/components/acao";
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
    <Acao
      type="button"
      onClick={async () => {
        await navigator.clipboard.writeText(codigo);
        setCopiado(true);
        setTimeout(() => setCopiado(false), 2500);
      }}
      icone={copiado ? "salvar" : "copiar"}
      rotulo={copiado ? "Copiado" : "Copiar PIX copia e cola"}
      className="acao-grande"
    >
      PIX
    </Acao>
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
      <div className="flex gap-2">
        {formas.map((f) => (
          <button
            key={f}
            type="button"
            disabled={!!enviando}
            onClick={() => gerar(f)}
            className="escolha flex-1"
          >
            {ROTULO[f]}
          </button>
        ))}
      </div>
      {erro && <p className="text-sm text-erro">{erro}</p>}
    </div>
  );
}
