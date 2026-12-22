"use client";

import { startTransition, useActionState, useRef, type FormEvent } from "react";

/**
 * useActionState sem o reset automático do React 19: com <form action>, um erro de
 * validação apagava tudo que a pessoa tinha digitado. Usar em <form onSubmit={enviar}>.
 * limpar: esvazia os campos quando dá certo (telas de cadastrar vários em sequência).
 */
export function useFormulario<E extends object | null>(acao: (estado: E, fd: FormData) => Promise<E>, limpar = false) {
  const form = useRef<HTMLFormElement>(null);
  const [estado, despachar, enviando] = useActionState<E | null, FormData>(async (anterior, fd) => {
    const r = await acao(anterior as E, fd);
    if (limpar && r && "ok" in r && r.ok) form.current?.reset();
    return r;
  }, null);
  const enviar = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    form.current = e.currentTarget;
    const fd = new FormData(e.currentTarget);
    startTransition(() => despachar(fd));
  };
  return [estado, enviar, enviando] as const;
}
