"use client";

import { useEffect, useState } from "react";
import { AcaoSegura } from "@/components/acao-segura";
import { useFormulario } from "@/components/usar-formulario";
import type { Destino } from "@/lib/app/equipe";
import { contarPublico, enviarAviso, type Resultado } from "@/modulos/equipe/acoes";

const GRUPOS = { igreja: "Igreja", evento: "Eventos", ministerio: "Ministérios", rede: "Redes", celula: "Células", turma: "Turmas" } as const;
const PUBLICO = { todos: "Todos", lideres: "Só líderes", confirmados: "Confirmados", pendentes: "Falta pagar" } as const;

export function FormAviso({ destinos }: { destinos: Omit<Destino, "igrejaId">[] }) {
  const [r, enviar, enviando] = useFormulario<Resultado>(enviarAviso, true);
  const [chave, setChave] = useState(`${destinos[0].alvo}:${destinos[0].id}`);
  const [publico, setPublico] = useState<Destino["publicos"][number]>("todos");
  const [contado, setContado] = useState<{ de: string; n: number | null } | null>(null);
  const d = destinos.find((x) => `${x.alvo}:${x.id}` === chave)!;
  const de = `${chave}:${publico}`;
  useEffect(() => {
    let vale = true;
    contarPublico(d.alvo, d.id, publico).then((n) => { if (vale) setContado({ de, n }); }, () => {});
    return () => { vale = false; };
  }, [d.alvo, d.id, publico, de]);
  // Só dá pra enviar sabendo pra quantos
  const n = contado?.de === de ? contado.n : null;
  return (
    <form onSubmit={enviar} className="superficie flex flex-col gap-3 rounded-xl p-5">
      <input type="hidden" name="alvo" value={d.alvo} /><input type="hidden" name="id" value={d.id} /><input type="hidden" name="publico" value={publico} />
      {destinos.length > 1
        ? (
          <select className="campo w-full font-semibold" aria-label="Pra quem" value={chave} onChange={(e) => { setChave(e.target.value); setPublico("todos"); }}>
            {(Object.keys(GRUPOS) as (keyof typeof GRUPOS)[]).map((g) => {
              const l = destinos.filter((x) => x.alvo === g);
              return l.length > 0 && <optgroup key={g} label={GRUPOS[g]}>{l.map((x) => <option key={x.id} value={`${x.alvo}:${x.id}`}>{x.nome}</option>)}</optgroup>;
            })}
          </select>
        )
        : <p className="text-lg font-semibold">{d.nome}</p>}
      {d.publicos.length > 1 && (
        <div className="opcoes" role="group" aria-label="Quem recebe">
          {d.publicos.map((p) => <button key={p} type="button" className="escolha" aria-pressed={p === publico} onClick={() => setPublico(p)}>{PUBLICO[p]}</button>)}
        </div>
      )}
      <input name="titulo" required minLength={3} maxLength={80} placeholder="Título" aria-label="Título" className="campo text-lg font-semibold" />
      <textarea name="texto" required minLength={3} maxLength={1000} rows={5} placeholder="Mensagem" aria-label="Mensagem" className="campo" />
      <input name="url" type="url" maxLength={500} placeholder="Link (opcional)" aria-label="Link" className="campo" />
      {r && <p role="status" className={r.ok ? "text-ok" : "text-erro"}>{r.aviso ?? r.erro}</p>}
      <div className="flex items-center justify-between gap-3">
        <span className="text-suave" aria-live="polite">{n === null ? "\u00a0" : n === 1 ? "1 pessoa" : `${n} pessoas`}</span>
        <AcaoSegura disabled={enviando || !n} icone="enviar" rotulo={`Enviar pra ${n ?? 0}`} tom="cheio" />
      </div>
    </form>
  );
}
