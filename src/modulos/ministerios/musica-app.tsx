"use client";

import { useRef, useState, type ReactNode } from "react";
import { Icone } from "@/components/icone";
import { TOM, transporCifra, transporTom } from "@/lib/ministerios/cifra";

export interface MusicaApp {
  id: string; titulo: string; artista: string | null; bpm: number | null; compasso: string | null; tom_original: string | null;
  link_cifra: string | null; link_video: string | null; cifra: string | null; letra: string | null; mapa: string[] | null;
  musica_anexos: { nome: string; url: string; tipo: string; ordem: number }[];
}

/** Música numa linha: tom, nome e vídeo. Tocar abre a cifra no tom do dia, letra, mapa e áudios. */
export function Musica({ m, tom, nota, detalhe, children }: { m: MusicaApp; tom: string | null; nota?: string | null; detalhe?: string; children?: ReactNode }) {
  const folha = useRef<HTMLDialogElement>(null);
  const partes = [m.cifra && "Cifra", m.letra && "Letra", !!m.mapa?.length && "Mapa"].filter((x) => !!x) as string[];
  const [parte, setParte] = useState(partes[0]);
  const base = tom ?? m.tom_original;
  const muda = !!base && TOM.test(base);
  const [atual, setAtual] = useState(base);
  const anexos = [...m.musica_anexos].sort((a, b) => a.ordem - b.ordem);
  const sobre = detalhe ?? [m.artista, m.bpm && `${m.bpm} bpm`, nota].filter(Boolean).join(", ");
  const cifra = m.cifra && atual && m.tom_original ? transporCifra(m.cifra, m.tom_original, atual) : m.cifra;
  return (
    <div className="toque">
      <button type="button" className="toque-meio flex items-center gap-[13px] text-left" onClick={() => { setAtual(base); folha.current?.showModal(); }}>
        <span className="ladrilho font-semibold">{base ?? <Icone nome="musicas" />}</span>
        <span className="min-w-0"><strong className="truncate">{m.titulo}</strong>{sobre && <small>{sobre}</small>}</span>
      </button>
      {m.link_video && <a href={m.link_video} target="_blank" rel="noreferrer" className="redondo" aria-label={`Ouvir ${m.titulo}`}><Icone nome="video" cheio /></a>}
      {children}
      <dialog ref={folha} className="folha" aria-label={m.titulo} onClick={(e) => e.target === e.currentTarget && folha.current?.close()}>
        <div className="flex items-start justify-between gap-3 px-1">
          <div className="min-w-0"><h2 className="text-2xl font-semibold leading-tight tracking-[-0.04em]">{m.titulo}</h2><p className="mt-1 text-suave">{[m.artista, m.bpm && `${m.bpm} bpm`, m.compasso].filter(Boolean).join(", ")}</p></div>
          <button type="button" className="redondo claro !bg-superficie" aria-label="Fechar" onClick={() => folha.current?.close()}><Icone nome="fechar" /></button>
        </div>
        {muda && (
          <div className="toque !min-h-0 !p-2">
            <button type="button" className="redondo claro" aria-label="Descer o tom" onClick={() => setAtual(transporTom(atual!, -1))}><Icone nome="menos" /></button>
            <strong className="flex-1 text-center !text-[26px]" aria-live="polite">{atual}</strong>
            <button type="button" className="redondo claro" aria-label="Subir o tom" onClick={() => setAtual(transporTom(atual!, 1))}><Icone nome="mais" /></button>
          </div>
        )}
        {partes.length > 1 && <div className="abas-app">{partes.map((p) => <button key={p} type="button" aria-pressed={p === parte} onClick={() => setParte(p)}>{p}</button>)}</div>}
        {parte && <pre className={`overflow-x-auto rounded-[26px] bg-superficie p-4 text-[14px] leading-relaxed ${parte === "Cifra" ? "font-mono" : "whitespace-pre-wrap font-[inherit]"}`}>{parte === "Cifra" ? cifra : parte === "Letra" ? m.letra : m.mapa?.join("\n")}</pre>}
        {[...(m.link_cifra ? [{ nome: "Cifra", url: m.link_cifra, tipo: "arquivo" }] : []), ...anexos].map((a) => (
          <a key={a.url + a.nome} href={a.url} target="_blank" rel="noreferrer" className="toque"><span className="ladrilho"><Icone nome={a.tipo === "audio" ? "som" : "texto"} cheio /></span><div><strong>{a.nome}</strong></div><Icone nome="abrir" /></a>
        ))}
      </dialog>
    </div>
  );
}
