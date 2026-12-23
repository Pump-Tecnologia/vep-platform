"use client";

import { useState } from "react";
import { Acao } from "@/components/acao";
import { Icone } from "@/components/icone";
import { useFormulario } from "@/components/usar-formulario";
import { pedir, type Resultado } from "@/modulos/app/acoes";
import { TIPO_PEDIDO } from "@/modulos/app/pedidos";

const TIPOS = ["oracao", "conversa", "batismo", "visita"] as const;
const DICA = { oracao: "Pelo que podemos orar?", conversa: "Sobre o quê? (opcional)", batismo: "Quer contar algo? (opcional)", visita: "Quem e onde? (opcional)" };

export function FormCuidado({ temCelula }: { temCelula: boolean }) {
  const [tipo, setTipo] = useState<(typeof TIPOS)[number]>("oracao");
  const [r, enviar, enviando] = useFormulario<Resultado>(pedir, true);
  return (
    <form onSubmit={enviar} className="superficie flex flex-col gap-3 rounded-xl p-4">
      <input type="hidden" name="tipo" value={tipo} />
      <div className="grid grid-cols-4 gap-2" role="group" aria-label="Tipo de pedido">
        {TIPOS.map((t) => (
          <button key={t} type="button" aria-pressed={t === tipo} onClick={() => setTipo(t)} className="escolha flex flex-col items-center gap-1 !px-1 text-sm">
            <Icone nome={TIPO_PEDIDO[t].icone} cheio={t === tipo} className="h-6 w-6" />{TIPO_PEDIDO[t].nome}
          </button>
        ))}
      </div>
      <textarea name="texto" rows={3} maxLength={2000} className="campo" placeholder={DICA[tipo]} aria-label={DICA[tipo]} />
      <div className="flex items-center justify-between gap-3">
        {temCelula && (tipo === "oracao" || tipo === "visita")
          ? <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="com_lider" value="1" />Meu líder também vê</label>
          : <span />}
        <Acao disabled={enviando} icone="enviar" rotulo="Enviar" />
      </div>
      {r && !r.ok && <p role="alert" className="text-sm text-erro">{r.erro}</p>}
      {r?.ok && <p role="status" className="text-sm text-ok">Enviado</p>}
    </form>
  );
}
