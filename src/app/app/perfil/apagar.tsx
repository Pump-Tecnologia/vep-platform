"use client";

import { AcaoSegura } from "@/components/acao-segura";
import { Situacao } from "@/components/ui";
import { useFormulario } from "@/components/usar-formulario";
import { pedir, type Resultado } from "@/modulos/app/acoes";

/** LGPD: a pessoa pede, a secretaria apaga (pode ter ingresso ou pagamento em aberto). */
export function ApagarConta({ pedido }: { pedido: boolean }) {
  const [r, enviar, enviando] = useFormulario<Resultado>(pedir);
  if (pedido || r?.ok) return <Situacao s="pendente">Exclusão pedida</Situacao>;
  return <form onSubmit={enviar}><input type="hidden" name="tipo" value="exclusao" /><AcaoSegura disabled={enviando} icone="remover" rotulo="Pedir pra apagar minha conta" /></form>;
}
