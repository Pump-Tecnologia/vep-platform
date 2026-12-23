"use client";

import { useTransition } from "react";
import { escolherIgreja } from "@/app/painel/acoes";
import { Icone } from "@/components/icone";

/** Filtra o painel por igreja. O select cobre o item inteiro: um toque já abre a lista. */
export function SeletorIgreja({ igrejas, atual }: { igrejas: { id: string; nome: string }[]; atual: string | null }) {
  const [trocando, iniciar] = useTransition();
  return (
    <div className={`trilho-item ${trocando ? "opacity-50" : ""}`}>
      <span className="bloco"><Icone nome="local" cheio={!!atual} className="h-6 w-6" /></span>
      <span className="nome">{igrejas.find((i) => i.id === atual)?.nome ?? "Todas as igrejas"}</span>
      <select
        key={atual ?? ""}
        aria-label="Igreja"
        defaultValue={atual ?? ""}
        disabled={trocando}
        onChange={(e) => iniciar(() => escolherIgreja(e.target.value))}
        className="absolute inset-0 w-full cursor-pointer opacity-0"
      >
        <option value="">Todas as igrejas</option>
        {igrejas.map((i) => <option key={i.id} value={i.id}>{i.nome}</option>)}
      </select>
    </div>
  );
}
