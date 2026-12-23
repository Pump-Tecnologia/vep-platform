"use client";

import { useEffect, useRef, useState } from "react";
import { Acao } from "@/components/acao";
import { AcaoSegura } from "@/components/acao-segura";
import { Avatar } from "@/components/avatar";
import { useFormulario } from "@/components/usar-formulario";
import type { TipoLideranca } from "@/lib/app/equipe";
import { buscarGente, definirPapel, tirarPapel, type Achada, type Resultado } from "@/modulos/equipe/acoes";
import { PAPEIS, type Papel } from "@/modulos/equipe/papeis";

export interface NoGrupo { id: string; nome: string; papel: string }
interface Escolha { papel: Papel; pessoa: { id: string; nome: string } | null }

/** Quem ocupa cada papel. Tocar em alguém muda o papel; o + de cada papel chama outra pessoa. */
export function EditorPapeis({ tipo, id, gente }: { tipo: TipoLideranca; id: string; gente: NoGrupo[] }) {
  const [escolha, setEscolha] = useState<Escolha | null>(null);
  return (
    <>
      {PAPEIS[tipo].map((papel) => {
        const nele = gente.filter((g) => g.papel === papel.id).sort((a, b) => a.nome.localeCompare(b.nome));
        return (
          <section key={papel.id} className="bloco-app">
            <div className="titulo-app">
              <h2>{papel.nome}{nele.length > 1 && <span className="ml-2 font-medium text-suave">{nele.length}</span>}</h2>
              <Acao type="button" onClick={() => setEscolha({ papel, pessoa: null })} icone={papel.unico && nele.length ? "trocar" : "mais"} rotulo={papel.unico && nele.length ? `Trocar ${papel.nome.toLowerCase()}` : `Adicionar: ${papel.nome.toLowerCase()}`} tom={nele.length ? "suave" : "cheio"} />
            </div>
            {nele.length > 0 && (
              <div className="toques">
                {nele.map((g) => <Pessoa key={g.id} g={g} tipo={tipo} id={id} mudar={PAPEIS[tipo].length > 1 && !papel.unico && tipo !== "turma" ? () => setEscolha({ papel, pessoa: g }) : undefined} />)}
              </div>
            )}
          </section>
        );
      })}
      {escolha && <Escolher tipo={tipo} id={id} gente={gente} inicial={escolha} fechar={() => setEscolha(null)} />}
    </>
  );
}

function Pessoa({ g, tipo, id, mudar }: { g: NoGrupo; tipo: TipoLideranca; id: string; mudar?: () => void }) {
  const [r, enviar, enviando] = useFormulario<Resultado>(tirarPapel);
  const semTirar = tipo === "celula" && g.papel === "membro";
  return (
    <form onSubmit={enviar} className="toque">
      <input type="hidden" name="tipo" value={tipo} /><input type="hidden" name="id" value={id} /><input type="hidden" name="pessoa" value={g.id} /><input type="hidden" name="papel" value={g.papel} />
      <Avatar nome={g.nome} />
      <div><strong>{g.nome}</strong>{r?.erro && <small role="alert" className="!whitespace-normal !text-erro">{r.erro}</small>}</div>
      {mudar && <Acao type="button" onClick={mudar} icone="editar" rotulo={`Mudar papel de ${g.nome}`} tom="suave" />}
      {!semTirar && <AcaoSegura disabled={enviando} icone="retirar" rotulo="Tirar" tom="suave" />}
    </form>
  );
}

function Escolher({ tipo, id, gente, inicial, fechar }: { tipo: TipoLideranca; id: string; gente: NoGrupo[]; inicial: Escolha; fechar: () => void }) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const [papel, setPapel] = useState(inicial.papel);
  const [pessoa, setPessoa] = useState(inicial.pessoa);
  const [termo, setTermo] = useState("");
  const [achadas, setAchadas] = useState<{ termo: string; lista: Achada[] } | null>(null);
  const [r, enviar, enviando] = useFormulario<Resultado>(definirPapel);
  useEffect(() => { dialogo.current?.showModal(); }, []);
  useEffect(() => { if (r?.ok) dialogo.current?.close(); }, [r]);

  const busca = termo.trim();
  useEffect(() => {
    if (busca.length < 3) return;
    let vale = true;
    const t = setTimeout(() => buscarGente(tipo, id, busca).then((lista) => { if (vale) setAchadas({ termo: busca, lista }); }, () => {}), 250);
    return () => { vale = false; clearTimeout(t); };
  }, [busca, tipo, id]);

  // Antes de digitar, sugere quem já é do grupo: líder costuma sair de dentro
  const sugeridas: Achada[] = gente.filter((g) => g.papel !== papel.id && g.nome.toLowerCase().includes(busca.toLowerCase())).slice(0, 8).map((g) => ({ id: g.id, nome: g.nome, detalhe: PAPEIS[tipo].find((p) => p.id === g.papel)?.nome ?? null }));
  const lista = busca.length < 3 ? sugeridas : (achadas?.lista ?? []);
  const outros = papel.id === "lider" ? gente.filter((g) => g.papel === "lider" && g.id !== pessoa?.id) : [];

  return (
    <dialog ref={dialogo} className="folha" aria-label={papel.nome} onClose={fechar} onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="min-w-0 truncate text-2xl">{pessoa?.nome ?? papel.nome}</h2>
        <Acao type="button" onClick={() => dialogo.current?.close()} icone="fechar" rotulo="Fechar" tom="suave" />
      </div>
      {!pessoa ? (
        <>
          <input type="search" autoFocus className="campo w-full" placeholder="Nome" aria-label="Buscar pessoa pelo nome" value={termo} onChange={(e) => setTermo(e.target.value)} />
          <div className="toques min-h-48">
            {lista.map((p) => (
              <button key={p.id} type="button" className="toque" onClick={() => setPessoa(p)}>
                <Avatar nome={p.nome} /><div><strong>{p.nome}</strong>{p.detalhe && <small>{p.detalhe}</small>}</div>
              </button>
            ))}
            {busca.length >= 3 && achadas?.termo === busca && !lista.length && <p className="py-6 text-center text-suave">Ninguém com esse nome</p>}
          </div>
        </>
      ) : (
        <form onSubmit={enviar} className="flex flex-col gap-4">
          <input type="hidden" name="tipo" value={tipo} /><input type="hidden" name="id" value={id} /><input type="hidden" name="pessoa" value={pessoa.id} /><input type="hidden" name="papel" value={papel.id} />
          {PAPEIS[tipo].length > 1 && (
            <div className="opcoes" role="group" aria-label="Papel">
              {PAPEIS[tipo].map((p) => <button key={p.id} type="button" className="escolha" aria-pressed={p.id === papel.id} onClick={() => setPapel(p)}>{p.nome}</button>)}
            </div>
          )}
          {outros.length > 0 && (
            <label className="rotulado">No lugar de
              <select name="no_lugar_de" className="campo" defaultValue="">
                <option value="">Ninguém, lideram juntos</option>
                {outros.map((o) => <option key={o.id} value={o.id}>{o.nome}</option>)}
              </select>
            </label>
          )}
          {r?.erro && <p role="alert" className="text-erro">{r.erro}</p>}
          <Acao disabled={enviando} icone="salvar" rotulo="Salvar" className="acao-grande" />
        </form>
      )}
    </dialog>
  );
}
