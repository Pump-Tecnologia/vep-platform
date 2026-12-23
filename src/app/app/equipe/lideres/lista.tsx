"use client";

import { useState } from "react";
import Link from "next/link";
import { Icone } from "@/components/icone";
import { Situacao, Vazio } from "@/components/ui";
import type { Grupo, TipoLideranca } from "@/lib/app/equipe";
import { GRUPO } from "@/modulos/equipe/papeis";

const limpo = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export function ListaGrupos({ grupos }: { grupos: Grupo[] }) {
  const tipos = (Object.keys(GRUPO) as TipoLideranca[]).filter((t) => grupos.some((g) => g.tipo === t));
  const [tipo, setTipo] = useState(tipos[0]);
  const [busca, setBusca] = useState("");
  const termo = limpo(busca.trim());
  const doTipo = termo ? grupos.filter((g) => limpo([g.nome, g.sobre, ...g.lideres.map((l) => l.nome)].join(" ")).includes(termo)) : grupos.filter((g) => g.tipo === tipo);
  // Sem líder primeiro: é o que precisa de alguém
  const lista = doTipo.sort((a, b) => Number(a.lideres.length > 0) - Number(b.lideres.length > 0));
  return (
    <>
      {grupos.length > 8 && <div><input type="search" className="campo w-full" placeholder="Buscar" aria-label="Buscar grupo ou líder" value={busca} onChange={(e) => setBusca(e.target.value)} /></div>}
      {!termo && tipos.length > 1 && (
        <div className="flex gap-2 overflow-x-auto [scrollbar-width:none]">
          {tipos.map((t) => <button key={t} type="button" className="escolha" aria-pressed={t === tipo} onClick={() => setTipo(t)}>{GRUPO[t].nome}</button>)}
        </div>
      )}
      <div className="toques">
        {lista.map((g) => (
          <Link key={g.id} href={`/app/equipe/lideres/${g.tipo}/${g.id}`} className="toque" data-espaco={GRUPO[g.tipo].area}>
            <span className="ladrilho"><Icone nome={GRUPO[g.tipo].icone} cheio /></span>
            <div><strong>{g.nome}</strong><small>{g.lideres.map((l) => l.nome).join(", ") || g.sobre || "\u00a0"}</small></div>
            {g.lideres.length ? <Icone nome="ir" /> : <Situacao s="pendente">Sem líder</Situacao>}
          </Link>
        ))}
      </div>
      {!lista.length && <Vazio>Nada encontrado</Vazio>}
    </>
  );
}
