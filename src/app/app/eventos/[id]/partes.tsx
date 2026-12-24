"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Avatar } from "@/components/avatar";
import { Icone } from "@/components/icone";
import { Situacao } from "@/components/ui";
import { diaDe, horaDe, semanaCheia } from "@/lib/app/datas";
import type { Informacao, ItemPrograma } from "@/lib/app/eventos";

interface Bilhete { id: string; nome: string; tipo: string; qr: string; entrou: boolean; alerta: string | null; dados: { nome: string; valor: string }[] }

/** Um QR por pessoa. Família passa pro lado. */
export function Ingressos({ lista }: { lista: Bilhete[] }) {
  const [i, setI] = useState(0);
  const trilho = useRef<HTMLDivElement>(null);
  const ir = (k: number) => trilho.current?.children[k]?.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
  return (
    <>
      <div ref={trilho} className="ingressos" onScroll={(e) => setI(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}>
        {lista.map((b) => (
          <article key={b.id} className="ingresso com-cor">
            <div className="qr" role="img" aria-label={`QR code de ${b.nome}`} dangerouslySetInnerHTML={{ __html: b.qr }} />
            <div className="quem">
              <div><small>{b.tipo}</small><strong>{b.nome}</strong></div>
              {b.entrou && <Situacao s="confirmado">Entrou</Situacao>}
            </div>
            {b.alerta && <span className="mt-3 self-start rounded-full bg-atencao-leve px-3 py-1 text-sm font-medium text-atencao">{b.alerta}</span>}
            {b.dados.length > 0 && <dl>{b.dados.map((d) => <div key={d.nome}><dt>{d.nome}</dt><dd>{d.valor}</dd></div>)}</dl>}
          </article>
        ))}
      </div>
      {lista.length > 1 && (
        <div className="pontos">
          {lista.map((b, k) => <button key={b.id} type="button" aria-label={`Ingresso de ${b.nome}`} aria-current={k === i || undefined} onClick={() => ir(k)} />)}
        </div>
      )}
    </>
  );
}

const ICONE_TIPO = { programacao: null, refeicao: "refeicao", transporte: "onibus" } as const;

/** Programação por dia. Durante o evento abre no dia certo, com o que está acontecendo em destaque. curto = só o destaque e o que ainda vem. */
export function Programa({ itens, agora: inicial, curto }: { itens: ItemPrograma[]; agora: number; curto?: boolean }) {
  const [agora, setAgora] = useState(inicial);
  useEffect(() => {
    const t = setInterval(() => setAgora(Date.now()), 30_000);
    const ja = setTimeout(() => setAgora(Date.now()), 0); // tela guardada: a hora do servidor é velha
    return () => { clearInterval(t); clearTimeout(ja); };
  }, []);
  const dias = [...new Set(itens.map((i) => diaDe(i.inicio)))];
  const hoje = diaDe(agora);
  const [escolhido, setEscolhido] = useState<string | null>(null);
  const dia = escolhido ?? (dias.includes(hoje) ? hoje : dias[0]);
  const doDia = itens.filter((i) => diaDe(i.inicio) === dia);
  // Sem hora de fim, vale até o próximo começar
  const fimDe = (i: ItemPrograma) => Date.parse(i.fim ?? itens.find((x) => x.inicio > i.inicio)?.inicio ?? "") || Date.parse(i.inicio) + 36e5;
  const rolando = doDia.findLast((i) => Date.parse(i.inicio) <= agora && agora < fimDe(i));
  const seguinte = doDia.find((i) => Date.parse(i.inicio) > agora);
  // Entre um momento e outro, o destaque é o próximo
  const destaque = dia === hoje ? (rolando ?? seguinte) : undefined;
  const depois = destaque === seguinte ? undefined : seguinte;
  const lista = doDia.filter((i) => i !== destaque && !(curto && dia === hoje && (Date.parse(i.inicio) <= agora || i === depois)));
  // Começa com hoje: os dias que já foram ficam no fim
  const ordem = dias.includes(hoje) ? [...dias.filter((d) => d >= hoje), ...dias.filter((d) => d < hoje)] : dias;
  return (
    <section className="bloco-app" aria-label="Programação">
      <div className="dias">
        {ordem.map((d) => <button key={d} type="button" aria-pressed={d === dia} onClick={() => setEscolhido(d)}>{semanaCheia(d)}</button>)}
      </div>
      {destaque && (
        <article className="ao-vivo">
          <div className="conduz">
            {destaque.conduz && <Avatar nome={destaque.conduz} />}
            <div className="min-w-0"><strong className="block">{destaque.conduz ?? destaque.local}</strong>{destaque.conduz && destaque.local && <small>{destaque.local}</small>}</div>
          </div>
          <p className="mt-8">{destaque === rolando ? `Agora, ${falta(fimDe(destaque) - agora)}` : `${horaDe(destaque.inicio)}, em ${duracao(Date.parse(destaque.inicio) - agora)}`}</p>
          <h3>{destaque.titulo}</h3>
          {depois && <p className="depois">{horaDe(depois.inicio)}<b>{depois.titulo}</b></p>}
        </article>
      )}
      <ol className="programa">
        {lista.map((i) => {
          const icone = ICONE_TIPO[i.tipo];
          return (
            <li key={i.id} data-passou={Date.parse(i.inicio) < agora || undefined}>
              <time dateTime={i.inicio}>{horaDe(i.inicio)}</time>
              <div className="min-w-0">
                <strong className="!flex items-center gap-2">{i.titulo}{icone && <Icone nome={icone} className="h-[17px] w-[17px] text-suave" />}</strong>
                {(i.conduz || i.local) && <p>{[i.conduz, i.local].filter(Boolean).join(", ")}</p>}
                {i.descricao && <p className="whitespace-pre-line">{i.descricao}</p>}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

const duracao = (ms: number) => { const m = Math.max(1, Math.round(ms / 6e4)); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""}`; };
const falta = (ms: number) => (Math.round(ms / 6e4) <= 1 ? "falta 1 min" : `${ms < 36e5 ? "faltam" : ms < 72e5 ? "falta" : "faltam"} ${duracao(ms)}`);

const escutar = (f: () => void) => { window.addEventListener("app:levar", f); return () => window.removeEventListener("app:levar", f); };

/** Mala: o que já separou fica marcado no aparelho. */
export function ListaLevar({ evento, itens }: { evento: string; itens: Informacao[] }) {
  const chave = `app:levar:${evento}`;
  const cru = useSyncExternalStore(escutar, () => localStorage.getItem(chave) ?? "[]", () => "[]");
  const feitos: string[] = JSON.parse(cru);
  const marcar = (id: string) => {
    localStorage.setItem(chave, JSON.stringify(feitos.includes(id) ? feitos.filter((f) => f !== id) : [...feitos, id]));
    window.dispatchEvent(new Event("app:levar"));
  };
  return (
    <section className="superficie levar rounded-xl p-5">
      <h2 className="mb-1 flex justify-between text-xl"><span>Na mala</span><span className="text-suave">{feitos.filter((f) => itens.some((i) => i.id === f)).length}/{itens.length}</span></h2>
      {itens.map((i) => (
        <label key={i.id}>
          <input type="checkbox" checked={feitos.includes(i.id)} onChange={() => marcar(i.id)} />
          <span>{i.titulo}{i.texto && <small className="block">{i.texto}</small>}</span>
        </label>
      ))}
    </section>
  );
}
