"use client";

import { AcaoSegura } from "@/components/acao-segura";
import { Situacao } from "@/components/ui";
import { useFormulario } from "@/components/usar-formulario";
import { pedir, type Resultado } from "@/modulos/app/acoes";

export function QueroServir({ ministerio, nome, pedido }: { ministerio: string; nome: string; pedido: boolean }) {
  const [r, enviar, enviando] = useFormulario<Resultado>(pedir);
  if (pedido || r?.ok) return <Situacao s="pendente">Pedido enviado</Situacao>;
  return (
    <form onSubmit={enviar}>
      <input type="hidden" name="tipo" value="servir" />
      <input type="hidden" name="ministerio" value={ministerio} />
      <AcaoSegura disabled={enviando} icone="servir" rotulo={`Quero servir${r?.erro ? `. ${r.erro}` : ""}`} tom="suave" />
      <span className="sr-only">{nome}</span>
    </form>
  );
}
