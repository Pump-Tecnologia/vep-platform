"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Icone } from "@/components/icone";
import { Situacao } from "@/components/ui";
import { diaDe, horaDe, numeroDoDia, semanaCurta } from "@/lib/app/datas";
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
          <article key={b.id} className="ingresso">
            <div className="qr" role="img" aria-label={`QR code de ${b.nome}`} dangerouslySetInnerHTML={{ __html: b.qr }} />
            <strong className="mt-3">{b.nome}</strong>
            <span className="flex items-center gap-2 text-suave">{b.tipo}{b.entrou && <Situacao s="confirmado">Entrou</Situacao>}</span>
            {b.alerta && <span className="mt-1 rounded-lg bg-atencao-leve px-3 py-1.5 text-sm font-semibold text-atencao">{b.alerta}</span>}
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

/** Programação por dia. Durante o evento abre no dia certo e marca o que está acontecendo. */
export function Programa({ itens, agora: inicial }: { itens: ItemPrograma[]; agora: number }) {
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
  return (
    <section className="bloco-app">
      <h2>Programação</h2>
      {dias.length > 1 && (
        <div className="dias">
          {dias.map((d) => <button key={d} type="button" aria-pressed={d === dia} onClick={() => setEscolhido(d)}><small>{semanaCurta(d)}</small><b>{numeroDoDia(d)}</b></button>)}
        </div>
      )}
      <ol className="programa">
        {doDia.map((i) => {
          const rolando = Date.parse(i.inicio) <= agora && agora < fimDe(i);
          const icone = ICONE_TIPO[i.tipo];
          return (
            <li key={i.id} data-agora={rolando || undefined} data-passou={(!rolando && Date.parse(i.inicio) < agora) || undefined} data-leve={icone ? true : undefined}>
              <time dateTime={i.inicio}>{horaDe(i.inicio)}</time>
              <div className="min-w-0">
                <strong className="!flex items-center gap-2">{icone && <Icone nome={icone} className="h-5 w-5" />}{i.titulo}</strong>
                {(i.conduz || i.local) && <p>{[i.conduz, i.local].filter(Boolean).join(", ")}</p>}
                {i.descricao && <p className="mt-1 whitespace-pre-line">{i.descricao}</p>}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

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
      <h2 className="flex justify-between text-lg"><span>Na mala</span><span className="text-suave">{feitos.filter((f) => itens.some((i) => i.id === f)).length}/{itens.length}</span></h2>
      {itens.map((i) => (
        <label key={i.id}>
          <input type="checkbox" checked={feitos.includes(i.id)} onChange={() => marcar(i.id)} />
          <span>{i.titulo}{i.texto && <small className="block">{i.texto}</small>}</span>
        </label>
      ))}
    </section>
  );
}
