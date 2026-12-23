"use client";

import { useState } from "react";
import { Acao } from "@/components/acao";

/** Abre o compartilhar do celular; sem ele, copia o link. */
export function Compartilhar({ titulo, caminho, tom = "faixa" }: { titulo: string; caminho: string; tom?: "faixa" | "suave" }) {
  const [copiado, setCopiado] = useState(false);
  async function enviar() {
    const url = new URL(caminho, location.origin).href;
    if (navigator.share) return navigator.share({ title: titulo, url }).catch(() => {});
    await navigator.clipboard.writeText(url);
    setCopiado(true);
    setTimeout(() => setCopiado(false), 2000);
  }
  return <Acao type="button" onClick={enviar} icone={copiado ? "salvar" : "compartilhar"} rotulo={copiado ? "Link copiado" : "Chamar alguém"} tom={tom} />;
}
