"use client";

import { Acao } from "@/components/acao";
import { useFormulario } from "@/components/usar-formulario";
import { lembrarPagamento } from "./acoes";

export function Lembrar({ pedidoId, lembrado }: { pedidoId: string; lembrado: boolean }) {
  const [r, enviar, enviando] = useFormulario(lembrarPagamento);
  const feito = lembrado || r?.ok;
  return (
    <form onSubmit={enviar} className="flex items-center gap-2">
      <input type="hidden" name="pedido_id" value={pedidoId} />
      {r?.erro && <span className="text-sm text-erro" role="alert">{r.erro}</span>}
      <Acao disabled={enviando || feito} icone={feito ? "feito" : "whatsapp"} rotulo={feito ? "Lembrado hoje" : "Lembrar no WhatsApp"} tom="suave" />
    </form>
  );
}
