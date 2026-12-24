"use client";

import { useRef } from "react";
import { Icone } from "@/components/icone";
import { useFormulario } from "@/components/usar-formulario";
import { fazerCheckin, type Resultado } from "@/modulos/escola/acoes";

/** Presença do aluno: ele digita o código que o professor mostra na sala. */
export function Cheguei({ aulaId }: { aulaId: string }) {
  const folha = useRef<HTMLDialogElement>(null);
  const [r, enviar, enviando] = useFormulario<Resultado>(fazerCheckin);
  return (
    <>
      <button type="button" className="etiqueta !h-[50px] !bg-cor !px-5 !text-[15px] !text-sobre" onClick={() => folha.current?.showModal()}><Icone nome="salvar" />Cheguei</button>
      <dialog ref={folha} className="folha" onClick={(e) => e.target === e.currentTarget && folha.current?.close()}>
        <form onSubmit={enviar} className="flex flex-col gap-3">
          <h2 className="px-1 text-xl font-semibold">Código da aula</h2>
          <input type="hidden" name="aulaId" value={aulaId} />
          <input name="codigo" required maxLength={10} autoComplete="off" autoCapitalize="characters" aria-label="Código da aula" className="campo w-full text-center !text-3xl font-semibold tracking-[0.2em]" />
          {r?.erro && <p role="alert" className="px-1 text-erro">{r.erro}</p>}
          <button className="pilula preta" disabled={enviando}><span>Confirmar presença</span><span><Icone nome="ir" /></span></button>
        </form>
      </dialog>
    </>
  );
}
