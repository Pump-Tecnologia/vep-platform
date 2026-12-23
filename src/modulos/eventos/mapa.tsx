"use client";

import Link from "next/link";
import { useState } from "react";
import { Acao } from "@/components/acao";
import { Avatares } from "@/components/avatar";
import { posicoes } from "./leque";

type Situacao = "pago" | "falta" | "livre";
export interface Lugar { id: string; nome: string; capacidade: number; /** Rótulo curto do mapa. */ lado?: "M" | "F" | null; detalhes: [string, string][]; pessoas: { nome: string; pago: boolean }[] }
export interface Mapa { id: "quartos" | "onibus"; nome: string; um: string; lugares: Lugar[]; /** Confirmados e pendentes ainda sem lugar aqui. */ sem: number; /** Onde arrumar. Sem permissão = sem link. */ href?: string }

const PASSO = 15;
/** Bolinhas de um lugar: preto pagou, cinza falta pagar, claro livre. */
function Bolinhas({ l, cols }: { l: Lugar; cols: number }) {
  const pagos = l.pessoas.filter((p) => p.pago).length;
  const linhas = Math.ceil(l.capacidade / cols);
  return Array.from({ length: Math.max(l.capacidade, l.pessoas.length) }, (_, i) => {
    const p: Situacao = i < pagos ? "pago" : i < l.pessoas.length ? "falta" : "livre";
    return <circle key={i} data-p={p} r={5.3} cx={((i % cols) - (cols - 1) / 2) * PASSO} cy={(Math.floor(i / cols) - (linhas - 1) / 2) * PASSO} />;
  });
}
const colunas = (cap: number) => Math.max(2, Math.ceil(Math.sqrt(cap * 1.3)));

/** Lugares do evento (quartos ou ônibus), com o escolhido ao lado. Só mostra: quem arruma é a tela de cada um. */
export function MapaDeLugares({ mapas, palco, children }: { mapas: Mapa[]; /** Onde a programação acontece, no centro do leque. */ palco?: string; children: React.ReactNode }) {
  const [qual, trocar] = useState(mapas[0].id);
  const mapa = mapas.find((m) => m.id === qual) ?? mapas[0];
  const maisCheio = [...mapa.lugares].sort((a, b) => b.pessoas.length - a.pessoas.length)[0];
  const [escolhido, escolher] = useState<string | null>(null);
  const lugar = mapa.lugares.find((l) => l.id === escolhido) ?? maisCheio;

  const soma = (f: (l: Lugar) => number) => mapa.lugares.reduce((s, l) => s + f(l), 0);
  const pagos = soma((l) => l.pessoas.filter((p) => p.pago).length);
  const dentro = soma((l) => l.pessoas.length);
  const livres = Math.max(0, soma((l) => l.capacidade) - dentro);
  const leque = mapa.id === "quartos" ? posicoes(mapa.lugares.length) : null;
  // Da esquerda pra direita: masculino, misto, feminino
  const ordem = [...mapa.lugares].sort((a, b) => peso(a) - peso(b));

  return (
    <div className="central">
      <section className="lado mapa">
        <h2>{mapa.nome}</h2>
        {mapas.length > 1 && (
          <div className="lado-ir flex gap-1.5" role="group" aria-label="O que mostrar">
            {mapas.map((m) => <Acao key={m.id} type="button" icone={m.id} rotulo={m.nome} tom={m.id === mapa.id ? "cheio" : "suave"} aria-pressed={m.id === mapa.id} onClick={() => trocar(m.id)} />)}
          </div>
        )}
        {leque && (
          <svg className="mapa-leque -mt-4" viewBox={`0 0 800 ${leque.altura}`} role="group" aria-label={mapa.nome}>
            {palco && <><rect x={310} y={6} width={180} height={48} rx={14} fill="#141414" /><text x={400} y={35} textAnchor="middle" fill="#fff" fontSize={13} fontWeight={500}>{palco}</text></>}
            {leque.pontos.map(({ x, y, giro }, i) => {
              const l = ordem[i];
              const cols = colunas(l.capacidade);
              const meia = (cols * PASSO) / 2 + 7, alto = (Math.ceil(l.capacidade / cols) * PASSO) / 2;
              return (
                <g key={l.id} {...botao(l)} transform={`translate(${x} ${y}) rotate(${giro})`}>
                  <rect className="lugar-fundo" x={-meia} y={-alto - 7} width={meia * 2} height={alto * 2 + 28} rx={13} />
                  <Bolinhas l={l} cols={cols} />
                  <text y={alto + 13} textAnchor="middle">{l.nome}</text>
                </g>
              );
            })}
            {ordem.some((l) => l.lado === "M") && <text x={30} y={leque.altura - 14} fontSize={12.5} fill="#6f6f6b">Masculino</text>}
            {ordem.some((l) => l.lado === "F") && <text x={770} y={leque.altura - 14} textAnchor="end" fontSize={12.5} fill="#6f6f6b">Feminino</text>}
          </svg>
        )}
        <div className="mapa-grade">
          {mapa.lugares.map((l) => {
            // Ônibus é comprido: quatro poltronas na largura
            const cols = mapa.id === "onibus" ? Math.ceil(l.capacidade / 4) : colunas(l.capacidade);
            const largura = cols * PASSO, altura = Math.ceil(l.capacidade / cols) * PASSO, zoom = mapa.id === "onibus" ? 1.7 : 1;
            return (
              <button key={l.id} type="button" className="lugar" aria-pressed={l.id === lugar?.id} aria-label={descricao(l)} onClick={() => escolher(l.id)}>
                <svg viewBox={`${-largura / 2} ${-altura / 2} ${largura} ${altura}`} width={largura * zoom} className="h-auto max-w-full" aria-hidden><Bolinhas l={l} cols={cols} /></svg>
                {l.nome}
              </button>
            );
          })}
        </div>
        <ul className="legenda mt-3">
          <li><i style={cor("#141414")} />{pagos} {pagos === 1 ? "pago" : "pagos"}</li>
          <li><i style={cor("#a3a3a0")} />{dentro - pagos} a pagar</li>
          <li><i style={cor("#dcdcd9")} />{livres} livres</li>
          {lugar && <li><i style={cor("var(--destaque)")} />{lugar.nome}</li>}
        </ul>
      </section>
      <div>
        {children}
        {lugar && (
          <section className="lado flex-1" aria-live="polite">
            <h2 className="!pr-0"><b className="flex-1">{/^[A-Z]?\d+$/i.test(lugar.nome) ? `${mapa.um} ${lugar.nome}` : lugar.nome}</b><span className="ocupacao">{lugar.pessoas.length} de {lugar.capacidade}</span></h2>
            {lugar.pessoas.length > 0 && <div className="my-1"><Avatares nomes={lugar.pessoas.map((p) => p.nome)} max={6} /></div>}
            <dl className="flex flex-col gap-2 pt-1">
              {lugar.detalhes.map(([k, v]) => <div key={k} className="flex justify-between gap-3"><dt className="text-suave">{k}</dt><dd className="truncate font-semibold">{v}</dd></div>)}
            </dl>
            {mapa.sem > 0 && (
              <div className="sugestao">
                <span><b>{mapa.sem} sem {mapa.um.toLowerCase()}</b><small>{livres} lugares livres</small></span>
                {mapa.href && <Acao href={mapa.href} icone={mapa.id === "quartos" ? "automatico" : "ir"} rotulo={mapa.id === "quartos" ? "Distribuir nos quartos" : "Ver os ônibus"} />}
              </div>
            )}
            {!mapa.sem && mapa.href && <Link href={mapa.href} className="sr-only">Abrir {mapa.nome.toLowerCase()}</Link>}
          </section>
        )}
      </div>
    </div>
  );

  function botao(l: Lugar) {
    const abrir = () => escolher(l.id);
    return {
      className: "lugar", role: "button", tabIndex: 0, "aria-pressed": l.id === lugar?.id, "aria-label": descricao(l), onClick: abrir,
      onKeyDown: (e: React.KeyboardEvent) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); abrir(); } },
    };
  }
}

const cor = (c: string) => ({ "--c": c }) as React.CSSProperties;
const peso = (l: Lugar) => (l.lado === "M" ? 0 : l.lado === "F" ? 2 : 1);
const descricao = (l: Lugar) => `${l.nome}, ${l.pessoas.length} de ${l.capacidade}`;
