"use client";

import { useEffect, useState } from "react";

/** Nome da ação ao passar o mouse, focar ou segurar o dedo. Um só pro sistema todo: lê data-dica. */
export function Dica() {
  const [d, setD] = useState<{ texto: string; x: number; y: number; lado: boolean } | null>(null);
  useEffect(() => {
    let espera: ReturnType<typeof setTimeout>;
    const alvo = (e: Event) => (e.target instanceof Element ? e.target.closest<HTMLElement>("[data-dica]") : null);
    const mostrar = (el: HTMLElement) => {
      const r = el.getBoundingClientRect();
      const lado = el.dataset.dicaLado === "direita";
      const x = lado ? r.right + 10 : Math.min(innerWidth - 70, Math.max(70, r.left + r.width / 2));
      setD({ texto: el.dataset.dica!, x, y: lado ? r.top + r.height / 2 : r.top > 56 ? r.top - 40 : r.bottom + 8, lado });
    };
    const sumir = () => { clearTimeout(espera); setD(null); };
    const entrar = (e: PointerEvent) => { const el = alvo(e); clearTimeout(espera); if (!el) return setD(null); if (e.pointerType === "mouse") espera = setTimeout(() => mostrar(el), 120); };
    const apertar = (e: PointerEvent) => { sumir(); const el = alvo(e); if (el && e.pointerType !== "mouse") espera = setTimeout(() => mostrar(el), 400); };
    const focar = (e: FocusEvent) => { const el = alvo(e); if (el?.matches(":focus-visible")) mostrar(el); };
    document.addEventListener("pointerover", entrar);
    document.addEventListener("pointerdown", apertar);
    document.addEventListener("pointerup", sumir);
    document.addEventListener("focusin", focar);
    document.addEventListener("focusout", sumir);
    window.addEventListener("scroll", sumir, true);
    return () => {
      clearTimeout(espera);
      document.removeEventListener("pointerover", entrar);
      document.removeEventListener("pointerdown", apertar);
      document.removeEventListener("pointerup", sumir);
      document.removeEventListener("focusin", focar);
      document.removeEventListener("focusout", sumir);
      window.removeEventListener("scroll", sumir, true);
    };
  }, []);
  if (!d) return null;
  return <div role="presentation" className={`dica ${d.lado ? "-translate-y-1/2" : "-translate-x-1/2"}`} style={{ left: d.x, top: d.y }}>{d.texto}</div>;
}
