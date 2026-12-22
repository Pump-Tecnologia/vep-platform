"use client";

import { useTransition } from "react";
import { escolherIgreja } from "@/app/painel/acoes";

export function SeletorIgreja({ igrejas, atual }: { igrejas: { id: string; nome: string }[]; atual: string | null }) {
  const [trocando, iniciar] = useTransition();
  return (
    <select
      key={atual ?? ""}
      aria-label="Igreja"
      defaultValue={atual ?? ""}
      disabled={trocando}
      onChange={(e) => iniciar(() => escolherIgreja(e.target.value))}
      className="min-w-0 max-w-56 truncate rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm disabled:opacity-60"
    >
      <option value="">Todas as igrejas</option>
      {igrejas.map((i) => (
        <option key={i.id} value={i.id}>{i.nome}</option>
      ))}
    </select>
  );
}
