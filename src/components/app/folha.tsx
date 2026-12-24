"use client";

import { useRef, type ReactNode } from "react";

/** Botão que sobe uma folha com o conteúdo. O conteúdo já vem na página, então abre sem sinal. */
export function Folha({ rotulo, classe, botao, children }: { rotulo: string; classe: string; botao: ReactNode; children: ReactNode }) {
  const folha = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button type="button" className={classe} aria-label={rotulo} onClick={() => folha.current?.showModal()}>{botao}</button>
      <dialog ref={folha} className="folha" aria-label={rotulo} onClick={(e) => e.target === e.currentTarget && folha.current?.close()}>{children}</dialog>
    </>
  );
}
