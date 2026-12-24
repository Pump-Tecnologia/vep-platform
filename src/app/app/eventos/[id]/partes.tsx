"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { Acao } from "@/components/acao";
import { Folha } from "@/components/app/folha";
import { Avatar } from "@/components/avatar";
import { Icone, type NomeIcone } from "@/components/icone";
import { useFormulario } from "@/components/usar-formulario";
import { diaDe, horaDe, numeroDoDia, semanaCurta } from "@/lib/app/datas";
import type { Bilhete } from "@/lib/app/bilhetes";
import type { Informacao, ItemPrograma } from "@/lib/app/eventos";
import { definirModoEvento, type Resultado } from "@/modulos/app/acoes";

export interface Parte { id: string; titulo: string; conteudo: ReactNode }

const ouvirEndereco = (f: () => void) => {
  window.addEventListener("hashchange", f);
  window.addEventListener("popstate", f);
  return () => { window.removeEventListener("hashchange", f); window.removeEventListener("popstate", f); };
};

/** Mostra a tela do evento ou uma parte dela (#cronograma, #levar...). Vai tudo na mesma página pra abrir sem sinal. */
export function Partes({ partes, children }: { partes: Parte[]; children: ReactNode }) {
  const atual = useSyncExternalStore(ouvirEndereco, () => location.hash.slice(1), () => "");
  const parte = partes.find((p) => p.id === atual);
  const daqui = useRef(false);
  useEffect(() => { if (parte) window.scrollTo(0, 0); }, [parte]);
  if (!parte) return <div className="partes" onClick={(e) => { if ((e.target as Element).closest('a[href^="#"]')) daqui.current = true; }}>{children}</div>;
  return (
    <div className="partes">
      <header className="faixa">
        <div className="faixa-topo !pl-0">
          <Acao type="button" icone="voltar" rotulo="Voltar" tom="faixa" onClick={() => (daqui.current ? history.back() : (location.hash = ""))} />
          <h1>{parte.titulo}</h1>
        </div>
      </header>
      {parte.conteudo}
    </div>
  );
}

/** Ingresso de cada pessoa. Família passa pro lado; o toque abre o QR. */
export function Ingressos({ lista }: { lista: Bilhete[] }) {
  const [i, setI] = useState(0);
  const trilho = useRef<HTMLDivElement>(null);
  const ir = (k: number) => trilho.current?.children[k]?.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
  return (
    <div className="flex flex-col gap-1">
      <div ref={trilho} className="ingressos" onScroll={(e) => setI(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}>
        {lista.map((b) => (
          <div key={b.id}>
            {b.pagar ? (
              <Link href={b.pagar} className="cartao-ingresso"><Avatar nome={b.nome} /><span><strong>{b.nome}</strong><small>{b.sobre}</small></span><span className="redondo"><Icone nome="ir" /></span></Link>
            ) : <Folha rotulo={`Ingresso de ${b.nome}`} classe="cartao-ingresso" botao={<><Avatar nome={b.nome} /><span><strong>{b.nome}</strong><small>{b.sobre}</small></span><span className="redondo"><Icone nome={b.entrou ? "salvar" : "camera"} cheio={!b.entrou} /></span></>}>
              <article className="ingresso">
                <div className="qr" role="img" aria-label={`QR code de ${b.nome}`} dangerouslySetInnerHTML={{ __html: b.qr }} />
                <div className="quem"><strong>{b.nome}</strong><small>{b.sobre}</small></div>
              </article>
            </Folha>}
          </div>
        ))}
      </div>
      {lista.length > 1 && (
        <div className="pontos -mb-3">
          {lista.map((b, k) => <button key={b.id} type="button" aria-label={`Ingresso de ${b.nome}`} aria-current={k === i || undefined} onClick={() => ir(k)} />)}
        </div>
      )}
    </div>
  );
}

/** Liga e desliga o Modo Evento: ligado, a tela inicial do app vira o evento. */
export function ModoEvento({ evento, ligado }: { evento: string; ligado: boolean }) {
  const [r, enviar, enviando] = useFormulario<Resultado>(definirModoEvento);
  return (
    <form onSubmit={enviar}>
      <input type="hidden" name="evento_id" value={evento} /><input type="hidden" name="ligado" value={ligado ? "0" : "1"} />
      <Acao disabled={enviando} icone="agora" rotulo={r?.erro ?? (ligado ? "Sair do Modo Evento" : "Entrar no Modo Evento")} tom={ligado ? "cheio" : "faixa"} />
    </form>
  );
}

/** Cronograma por dia. Durante o evento abre no dia certo, com o que está acontecendo na cor do evento. curto = só o de agora e os dois próximos. */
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
  // Sem hora de fim, vale até o próximo começar
  const fimDe = (i: ItemPrograma) => Date.parse(i.fim ?? itens.find((x) => x.inicio > i.inicio)?.inicio ?? "") || Date.parse(i.inicio) + 36e5;
  const rolando = itens.findLast((i) => Date.parse(i.inicio) <= agora && agora < fimDe(i));
  const lista = curto ? itens.filter((i) => i === rolando || Date.parse(i.inicio) > agora).slice(0, 3) : itens.filter((i) => diaDe(i.inicio) === dia);
  return (
    <>
      {!curto && dias.length > 1 && (
        <div className="dias">
          {dias.map((d) => <button key={d} type="button" aria-pressed={d === dia} onClick={() => setEscolhido(d)}>{semanaCurta(d)}<b>{Number(numeroDoDia(d))}</b></button>)}
        </div>
      )}
      <ol className="toques">
        {lista.map((i) => (
          <li key={i.id} className={`toque ${i === rolando ? "agora" : ""}`} data-passou={(i !== rolando && fimDe(i) <= agora) || undefined}>
            <time className="hora" dateTime={i.inicio}>{horaDe(i.inicio)}</time>
            <div><strong>{i.titulo}</strong>{(i.local || i.descricao) && <small className="!whitespace-pre-line">{[i.local, i.descricao].filter(Boolean).join("\n")}</small>}</div>
            {i === rolando && <span className="etiqueta"><Icone nome="agora" />Agora</span>}
          </li>
        ))}
      </ol>
    </>
  );
}

const escutar = (f: () => void) => { window.addEventListener("app:levar", f); return () => window.removeEventListener("app:levar", f); };

/** Desenho do item pelo nome que a equipe escreveu. */
const MALA: [RegExp, NomeIcone][] = [
  [/barraca/i, "barraca"], [/documento|identidade|\brg\b/i, "documento"], [/b[íi]blia|caderno|livro/i, "escola"], [/colch|cama|len[çc]ol|travesseiro|cobertor|dormir/i, "quartos"], [/lanterna/i, "lanterna"],
  [/toalha/i, "toalha"], [/roupa|camis|casaco|agasalho/i, "roupa"], [/[áa]gua|garrafa/i, "agua"], [/rem[ée]dio|medica/i, "remedio"], [/protetor|repelente|solar/i, "sol"],
];
const iconeDaMala = (titulo: string) => MALA.find(([r]) => r.test(titulo))?.[1] ?? "mochila";

const separados = (evento: string) => localStorage.getItem(`app:levar:${evento}`) ?? "[]";
/** "3 de 9" no atalho da mala, do que foi marcado neste aparelho. */
export function NaMala({ evento, ids }: { evento: string; ids: string[] }) {
  const feitos: string[] = JSON.parse(useSyncExternalStore(escutar, () => separados(evento), () => "[]"));
  return <>{ids.filter((i) => feitos.includes(i)).length} de {ids.length}</>;
}

/** Mala: o que já separou fica marcado no aparelho. */
export function ListaLevar({ evento, itens }: { evento: string; itens: Informacao[] }) {
  const chave = `app:levar:${evento}`;
  const cru = useSyncExternalStore(escutar, () => separados(evento), () => "[]");
  const feitos: string[] = JSON.parse(cru);
  const marcar = (id: string) => {
    localStorage.setItem(chave, JSON.stringify(feitos.includes(id) ? feitos.filter((f) => f !== id) : [...feitos, id]));
    window.dispatchEvent(new Event("app:levar"));
  };
  const n = itens.filter((i) => feitos.includes(i.id)).length;
  return (
    <>
      <div className="toque preta !min-h-[84px] !px-6"><div><strong className="!text-[26px] !tracking-[-0.04em]">{n} de {itens.length}</strong></div><span className="passos w-2/5">{itens.map((i, k) => <i key={i.id} data-feito={k < n || undefined} />)}</span></div>
      <section className="bloco levar">
        {itens.map((i) => (
          <label key={i.id}>
            <span className="ladrilho"><Icone nome={iconeDaMala(i.titulo)} cheio /></span>
            <span>{i.titulo}{i.texto && <small>{i.texto}</small>}</span>
            <input type="checkbox" checked={feitos.includes(i.id)} onChange={() => marcar(i.id)} />
          </label>
        ))}
      </section>
    </>
  );
}
