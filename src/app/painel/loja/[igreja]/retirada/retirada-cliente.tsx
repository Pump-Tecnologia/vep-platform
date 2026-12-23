"use client";

import { Acao } from "@/components/acao";
import { Situacao } from "@/components/ui";
import { useEffect, useRef, useState } from "react";
import { brl } from "@/lib/format";
import { input, lerErro } from "@/app/loja/carrinho";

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
        <Acao type="submit" disabled={ocupado} icone="buscar" rotulo="Buscar" />
        <Acao type="button" onClick={() => setCamera((c) => !c)} icone={camera ? "fechar" : "camera"} rotulo={camera ? "Fechar câmera" : "Ler QR code"} tom="suave" />
      </form>
      {camera && <video ref={video} className="w-full rounded-xl bg-black" muted playsInline />}
      {erro && <p className="rounded-lg bg-erro-leve p-3 text-erro">{erro}</p>}

      {pedido && (
        <section className="flex flex-col gap-3 rounded-xl superficie p-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="font-mono text-lg font-bold">{pedido.codigo_retirada}</p>
              <p className="font-semibold">{pedido.pessoas?.nome}</p>
            </div>
            <Situacao s={pedido.status} />
          </div>
          <ul className="flex flex-col gap-1 text-sm">
            {pedido.itens_pedido.map((i) => (
              <li key={i.id} className="flex justify-between">
                <span>
                  {i.quantidade}× {i.variacoes.produtos.nome} ({i.variacoes.nome})
                </span>
                <span className={i.entregue_em ? "text-ok" : "text-suave"}>{i.entregue_em ? "entregue" : "a entregar"}</span>
              </li>
            ))}
          </ul>
          <p className="text-sm text-suave">Total {brl(pedido.valor_centavos)}</p>
          {pedido.status === "pago" && pendente && (
            <Acao type="button" onClick={entregar} disabled={ocupado} icone="entregar" rotulo="Marcar como entregue" />
          )}
          {pedido.status === "pago" && !pendente && <p className="font-semibold text-ok">Tudo entregue</p>}
          {pedido.status !== "pago" && <p className="font-semibold text-atencao">Pagamento ainda não confirmado: não entregar.</p>}
        </section>
      )}
    </div>
  );
}
