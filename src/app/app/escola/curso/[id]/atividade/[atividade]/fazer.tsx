"use client";

import { useState, useTransition } from "react";
import { Icone } from "@/components/icone";
import { enviarAtividade } from "@/modulos/escola/acoes";

interface Questao { id: string; tipo: string; enunciado: string; opcoes: string[] | null }
interface Resposta { opcao: number | null; texto: string }

/** Trabalho (texto ou link) ou prova (uma questão por bloco). Depois de enviar não dá pra mudar. */
export function FazerAtividade({ matriculaId, atividadeId, questoes, texto: inicial, arquivo: link }: { matriculaId: string; atividadeId: string; questoes: Questao[]; texto: string; arquivo: string }) {
  const [texto, setTexto] = useState(inicial);
  const [arquivo, setArquivo] = useState(link);
  const [respostas, setRespostas] = useState<Record<string, Resposta>>({});
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, iniciar] = useTransition();
  const de = (id: string) => respostas[id] ?? { opcao: null, texto: "" };
  const mudar = (id: string, r: Partial<Resposta>) => setRespostas((x) => ({ ...x, [id]: { ...de(id), ...r } }));
  const faltam = questoes.filter((q) => de(q.id).opcao === null && !de(q.id).texto.trim()).length;

  function enviar(e: React.FormEvent) {
    e.preventDefault();
    if (faltam) return setErro(faltam === 1 ? "Falta 1 questão." : `Faltam ${faltam} questões.`);
    setErro(null);
    iniciar(async () => {
      const r = await enviarAtividade({ matriculaId, atividadeId, texto, arquivoUrl: arquivo.trim(), respostas: questoes.map((q) => ({ questaoId: q.id, ...de(q.id) })) });
      if (r && !r.ok) setErro(r.erro ?? "Não deu pra enviar. Tente de novo.");
    });
  }

  return (
    <form onSubmit={enviar} className="flex flex-col gap-2">
      {questoes.map((q, k) => (
        <fieldset key={q.id} className="bloco flex flex-col gap-2">
          <legend className="contents"><strong className="mb-2 block text-[17px]">{k + 1}. {q.enunciado}</strong></legend>
          {q.opcoes?.length
            ? q.opcoes.map((o, i) => (
              <label key={i} className="flex cursor-pointer items-center gap-3 rounded-[20px] bg-white px-4 py-3.5 font-medium has-checked:bg-cor has-checked:text-sobre">
                <input type="radio" name={q.id} className="sr-only" checked={de(q.id).opcao === i + 1} onChange={() => mudar(q.id, { opcao: i + 1 })} />{o}
              </label>
            ))
            : <textarea className="campo" rows={4} aria-label="Resposta" value={de(q.id).texto} onChange={(e) => mudar(q.id, { texto: e.target.value })} />}
        </fieldset>
      ))}
      {!questoes.length && (
        <div className="bloco flex flex-col gap-2">
          <textarea className="campo" rows={8} placeholder="Escreva aqui" aria-label="Texto do trabalho" value={texto} onChange={(e) => setTexto(e.target.value)} required={!arquivo} />
          <input className="campo" type="url" placeholder="Ou cole um link" aria-label="Link do trabalho" value={arquivo} onChange={(e) => setArquivo(e.target.value)} />
        </div>
      )}
      {erro && <p role="alert" className="rounded-[22px] bg-erro-leve px-5 py-4 text-erro">{erro}</p>}
      <button className="pilula preta !min-h-16" disabled={enviando}><span>Enviar</span><span><Icone nome="ir" /></span></button>
    </form>
  );
}
