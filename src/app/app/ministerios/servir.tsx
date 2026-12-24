"use client";

import { AcaoSegura } from "@/components/acao-segura";
import { useFormulario } from "@/components/usar-formulario";
import { pedir, type Resultado } from "@/modulos/app/acoes";

export function QueroServir({ ministerio, nome, pedido }: { ministerio: string; nome: string; pedido: boolean }) {
  const [r, enviar, enviando] = useFormulario<Resultado>(pedir);
  if (pedido || r?.ok) return <span className="etiqueta">Pedido enviado</span>;
  return (
    <form onSubmit={enviar}>
      <input type="hidden" name="tipo" value="servir" />
      <input type="hidden" name="ministerio" value={ministerio} />
      <AcaoSegura disabled={enviando} icone="mais" rotulo="Quero servir" tom="suave" />
      <span className="sr-only">{nome}</span>
      {r?.erro && <span role="alert" className="text-sm text-erro">{r.erro}</span>}
    </form>
  );
}
