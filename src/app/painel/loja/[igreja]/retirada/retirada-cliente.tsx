"use client";

import { useEffect, useRef, useState } from "react";
import { brl } from "@/lib/format";
import { botao, input, lerErro } from "@/app/loja/carrinho";

interface PedidoRetirada {
  id: string;
  status: string;
  valor_centavos: number;
  codigo_retirada: string;
  pessoas: { nome: string; telefone: string | null } | null;
  itens_pedido: { id: string; quantidade: number; entregue_em: string | null; variacoes: { nome: string; produtos: { nome: string } } }[];
}

export function RetiradaCliente({ igrejaId }: { igrejaId: string }) {
  const [codigo, setCodigo] = useState("");
  const [pedido, setPedido] = useState<PedidoRetirada | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [camera, setCamera] = useState(false);
  const video = useRef<HTMLVideoElement>(null);

  async function buscar(c: string) {
    const cod = c.trim().toUpperCase();
    if (!/^[0-9A-F]{6}$/.test(cod)) return setErro("O código tem 6 letras/números.");
    setErro(null);
    setOcupado(true);
    try {
      const res = await fetch(`/api/painel/loja/${igrejaId}/retirada?codigo=${cod}`);
      if (!res.ok) throw new Error(await lerErro(res));
      setPedido(await res.json());
      setCodigo(cod);
    } catch (err) {
      setPedido(null);
      setErro(err instanceof Error ? err.message : String(err));
    } finally {
      setOcupado(false);
    }
  }

  async function entregar() {
    if (!pedido) return;
    setOcupado(true);
    setErro(null);
    try {
      const res = await fetch(`/api/painel/loja/${igrejaId}/retirada`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ codigo: pedido.codigo_retirada }),
      });
      if (!res.ok) throw new Error(await lerErro(res));
      setPedido(await res.json());
      if (navigator.vibrate) navigator.vibrate(80);
    } catch (err) {
      setErro(err instanceof Error ? err.message : String(err));
    } finally {
      setOcupado(false);
    }
  }

  // Leitor de QR (mesmo do check-in)
  useEffect(() => {
    if (!camera || !video.current) return;
    let parar: (() => void) | undefined;
    (async () => {
      const { default: QrScanner } = await import("qr-scanner");
      const scanner = new QrScanner(
        video.current!,
        (r) => {
          setCamera(false);
          buscar(r.data);
        },
        { preferredCamera: "environment", highlightScanRegion: true, maxScansPerSecond: 5 },
      );
      await scanner.start();
      parar = () => {
        scanner.stop();
        scanner.destroy();
      };
    })().catch(() => {
      setErro("Não consegui abrir a câmera. Digite o código.");
      setCamera(false);
    });
    return () => parar?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [camera]);

  const pendente = pedido?.itens_pedido.some((i) => !i.entregue_em);

  return (
    <div className="flex flex-col gap-4">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          buscar(codigo);
        }}
        className="flex gap-2"
      >
        <input
          className={`${input} font-mono text-xl uppercase tracking-widest`}
          placeholder="Código"
          maxLength={6}
          value={codigo}
          onChange={(e) => setCodigo(e.target.value)}
        />
        <button type="submit" disabled={ocupado} className="rounded-lg bg-slate-900 px-4 font-semibold text-white">
          Buscar
        </button>
        <button type="button" onClick={() => setCamera((c) => !c)} className="rounded-lg border border-slate-300 px-3">
          {camera ? "Fechar" : "QR"}
        </button>
      </form>
      {camera && <video ref={video} className="w-full rounded-xl bg-black" muted playsInline />}
      {erro && <p className="rounded-lg bg-red-50 p-3 text-red-800">{erro}</p>}

      {pedido && (
        <section className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="font-mono text-lg font-bold">{pedido.codigo_retirada}</p>
              <p className="font-semibold">{pedido.pessoas?.nome}</p>
            </div>
            <span
              className={`rounded-full px-2 py-1 text-xs font-semibold ${pedido.status === "pago" ? "bg-green-100 text-green-800" : "bg-amber-100 text-amber-800"}`}
            >
              {pedido.status}
            </span>
          </div>
          <ul className="flex flex-col gap-1 text-sm">
            {pedido.itens_pedido.map((i) => (
              <li key={i.id} className="flex justify-between">
                <span>
                  {i.quantidade}× {i.variacoes.produtos.nome} ({i.variacoes.nome})
                </span>
                <span className={i.entregue_em ? "text-green-700" : "text-slate-400"}>{i.entregue_em ? "entregue" : "a entregar"}</span>
              </li>
            ))}
          </ul>
          <p className="text-sm text-slate-500">Total {brl(pedido.valor_centavos)}</p>
          {pedido.status === "pago" && pendente && (
            <button type="button" onClick={entregar} disabled={ocupado} className={botao}>
              Marcar como entregue
            </button>
          )}
          {pedido.status === "pago" && !pendente && <p className="font-semibold text-green-700">Tudo entregue ✓</p>}
          {pedido.status !== "pago" && <p className="font-semibold text-amber-800">Pagamento ainda não confirmado: não entregar.</p>}
        </section>
      )}
    </div>
  );
}
