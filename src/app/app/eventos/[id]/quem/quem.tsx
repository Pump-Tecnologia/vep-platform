"use client";

import { useState } from "react";
import { Avatar } from "@/components/avatar";
import { Icone } from "@/components/icone";
import { Vazio } from "@/components/ui";
import type { Compra } from "@/lib/evento-compras";
import { linkWhats } from "@/lib/format";

export function Quem({ evento, pessoas }: { evento: string; pessoas: Compra[] }) {
  const comprou = pessoas.filter((p) => p.situacao === "comprou");
  const falta = pessoas.filter((p) => p.situacao !== "comprou");
  const [aba, setAba] = useState<"comprou" | "falta">(falta.length ? "falta" : "comprou");
  const lista = aba === "comprou" ? comprou : falta;
  const variasCelulas = new Set(pessoas.map((p) => p.celula_id)).size > 1;
  return (
    <>
      <div className="toque agora !pl-5">
        <div><strong className="!text-xl">{evento}</strong>{!variasCelulas && pessoas[0]?.celula && <small>{pessoas[0].celula}</small>}</div>
        <b className="pr-2 text-[34px] font-semibold tracking-[-0.045em]">{comprou.length}<span className="opacity-65"> de {pessoas.length}</span></b>
      </div>
      <div className="abas-app">
        <button type="button" aria-pressed={aba === "comprou"} onClick={() => setAba("comprou")}>Comprou {comprou.length}</button>
        <button type="button" aria-pressed={aba === "falta"} onClick={() => setAba("falta")}>Falta {falta.length}</button>
      </div>
      <ul className="toques">
        {lista.map((p) => {
          const sobre = [p.situacao === "falta_pagar" && "Falta pagar", variasCelulas && p.celula].filter(Boolean).join(", ");
          return (
            <li key={p.pessoa_id} className="toque">
              <Avatar nome={p.nome} />
              <div><strong>{p.nome}</strong>{sobre && <small>{sobre}</small>}</div>
              {p.telefone && <a href={linkWhats(p.telefone)} target="_blank" rel="noreferrer" aria-label={`Chamar ${p.nome} no WhatsApp`} className={`redondo ${aba === "comprou" ? "claro" : ""}`}><Icone nome="whatsapp" cheio /></a>}
            </li>
          );
        })}
      </ul>
      {!lista.length && <Vazio>Ninguém ainda</Vazio>}
    </>
  );
}
