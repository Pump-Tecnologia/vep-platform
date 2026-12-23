"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { buscarTudo, type Achado } from "@/app/painel/busca";
import { Icone } from "@/components/icone";
import { ICONE_ESPACO } from "@/components/ui";
import { corEvento, iconeEvento } from "@/lib/evento-visual";


const simples = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** Busca única (Ctrl K): pessoa, evento, célula, ministério, turma ou tela. Só acha o que a pessoa pode ver. */
export function Busca({ destinos }: { destinos: Achado[] }) {
  const caixa = useRef<HTMLDialogElement>(null);
  const [q, setQ] = useState("");
  const [achados, setAchados] = useState<{ q: string; lista: Achado[] }>({ q: "", lista: [] });
  const [marcado, setMarcado] = useState(0);
  const { push } = useRouter();
  const termo = q.trim();

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); caixa.current?.showModal(); }
    };
    addEventListener("keydown", tecla);
    return () => removeEventListener("keydown", tecla);
  }, []);

  useEffect(() => {
    if (termo.length < 2) return;
    let vale = true;
    const t = setTimeout(async () => { const lista = await buscarTudo(termo).catch(() => []); if (vale) setAchados({ q: termo, lista }); }, 220);
    return () => { vale = false; clearTimeout(t); };
  }, [termo]);

  const telas = destinos.filter((d) => simples(d.nome).includes(simples(termo))).slice(0, termo ? 4 : 8);
  const lista = [...telas, ...(termo.length >= 2 ? achados.lista : [])];
  const fechar = () => { caixa.current?.close(); setQ(""); setMarcado(0); };
  const esperando = termo.length >= 2 && achados.q !== termo;

  return (
    <>
      <button type="button" className="trilho-item" onClick={() => caixa.current?.showModal()} aria-label="Buscar" aria-keyshortcuts="Control+K">
        <span className="bloco"><Icone nome="buscar" className="h-6 w-6" /></span>
        <span className="nome">Buscar</span>
      </button>
      <dialog ref={caixa} className="busca" aria-label="Buscar" onClose={() => setQ("")} onClick={(e) => e.target === e.currentTarget && fechar()}>
        <div className="busca-campo">
          <Icone nome="buscar" className="h-6 w-6" />
          <input
            autoFocus
            type="search"
            value={q}
            aria-label="Buscar"
            placeholder="Buscar"
            onChange={(e) => { setQ(e.target.value); setMarcado(0); }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") { e.preventDefault(); setMarcado((m) => Math.min(lista.length - 1, m + 1)); }
              if (e.key === "ArrowUp") { e.preventDefault(); setMarcado((m) => Math.max(0, m - 1)); }
              if (e.key === "Enter" && lista[marcado]) { push(lista[marcado].href); fechar(); }
            }}
          />
        </div>
        <ul className={esperando ? "opacity-60" : ""}>
          {lista.map((a, i) => (
            <li key={a.href + a.nome}>
              <Link href={a.href} data-espaco={a.espaco} style={corEvento(a.cor)} data-marcado={i === marcado || undefined} onClick={fechar} onPointerMove={() => setMarcado(i)}>
                <span className="ladrilho"><Icone nome={a.espaco === "evento" ? iconeEvento(a.icone) : ICONE_ESPACO[a.espaco]} cheio /></span>
                <span className="min-w-0 flex-1 truncate font-semibold">{a.nome}</span>
                {a.detalhe && <span className="truncate text-sm text-suave">{a.detalhe}</span>}
              </Link>
            </li>
          ))}
          {!lista.length && !esperando && <li className="p-6 text-center text-suave">Nada com esse nome.</li>}
        </ul>
      </dialog>
    </>
  );
}
