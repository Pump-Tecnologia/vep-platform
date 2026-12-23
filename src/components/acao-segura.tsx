"use client";

import { useEffect, useState } from "react";
import { Icone, type NomeIcone } from "./icone";

/**
 * Ação que não tem volta fácil (cancela, tira acesso, avisa gente). O primeiro toque só
 * arma e diz o que vai acontecer; o segundo faz. Desarma sozinha.
 */
export function AcaoSegura({ icone, rotulo, tom = "perigo", disabled, aoConfirmar }: { icone: NomeIcone; rotulo: string; tom?: "cheio" | "suave" | "perigo" | "faixa"; disabled?: boolean; aoConfirmar?: () => void }) {
  const [armada, setArmada] = useState(false);
  useEffect(() => {
    if (!armada) return;
    const t = setTimeout(() => setArmada(false), 4000);
    return () => clearTimeout(t);
  }, [armada]);
  return (
    <button
      type={aoConfirmar ? "button" : "submit"}
      disabled={disabled}
      aria-label={armada ? `Confirmar: ${rotulo}` : rotulo}
      data-dica={armada ? undefined : rotulo}
      className={`acao acao-${armada ? "armada" : tom}`}
      onBlur={() => setArmada(false)}
      onClick={(e) => {
        // Toque duplo sem querer não confirma.
        if (e.detail > 1) return e.preventDefault();
        if (!armada) e.preventDefault();
        else aoConfirmar?.();
        setArmada(!armada);
      }}
    >
      <Icone nome={icone} />
      {armada && <span>{rotulo}?</span>}
    </button>
  );
}
