"use client";

import { useTransition } from "react";
import { escolherIgreja } from "@/app/painel/acoes";
import { Icone } from "@/components/icone";

/** Igreja que o painel está mostrando. Com mais de uma, o select cobre o item inteiro: um toque já abre a lista. */
export function SeletorIgreja({ igrejas, atual }: { igrejas: { id: string; nome: string }[]; atual: string | null }) {
  const [trocando, iniciar] = useTransition();
  const varias = igrejas.length > 1;
  return (
    <div className={`menu-igreja ${trocando ? "opacity-50" : ""}`}>
      <span className="marca"><Icone nome="cruz" /></span>
      <span className="nome">{igrejas.find((i) => i.id === atual)?.nome ?? (varias ? "Todas as igrejas" : igrejas[0]?.nome)}</span>
      {varias && (
        <select key={atual ?? ""} aria-label="Igreja" defaultValue={atual ?? ""} disabled={trocando} onChange={(e) => iniciar(() => escolherIgreja(e.target.value))}>
          <option value="">Todas as igrejas</option>
          {igrejas.map((i) => <option key={i.id} value={i.id}>{i.nome}</option>)}
        </select>
      )}
    </div>
  );
}
