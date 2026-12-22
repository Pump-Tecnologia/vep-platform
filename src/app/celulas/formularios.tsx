"use client";

import { useActionState } from "react";
import { adicionarPessoa, criarCelula, publicarEstudo, type Resultado } from "./acoes";

const campo = "rounded-lg border border-slate-300 bg-white p-2";
const DIAS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];

function Enviar({ pendente, texto }: { pendente: boolean; texto: string }) {
  return (
    <button disabled={pendente} className="rounded-xl bg-slate-900 py-3 font-medium text-white disabled:opacity-60">
      {pendente ? "Salvando…" : texto}
    </button>
  );
}

type Estrutura = { id: string; igreja_id: string; nome: string; nivel: string };

export function FormEstudo({ igrejas, estruturas, hoje, podeTodas }: { igrejas: { id: string; nome: string }[]; estruturas: Estrutura[]; hoje: string; podeTodas: boolean }) {
  const [estado, acao, pendente] = useActionState<Resultado | null, FormData>(publicarEstudo, null);
  return (
    <form action={acao} className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4">
      <h2 className="font-medium">Publicar estudo da semana</h2>
      <div className="grid grid-cols-2 gap-2">
        <label className="flex flex-col gap-1 text-sm">
          Igreja
          <select name="igreja" className={campo} required>
            {igrejas.map((i) => <option key={i.id} value={i.id}>{i.nome}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Para
          <select name="estrutura" className={campo} defaultValue={podeTodas ? "" : estruturas[0]?.id}>
            {podeTodas && <option value="">Todas as células</option>}
            {estruturas.map((e) => <option key={e.id} value={e.id}>{e.nome}</option>)}
          </select>
        </label>
      </div>
      <label className="flex flex-col gap-1 text-sm">
        Semana que começa em
        <input type="date" name="semana" defaultValue={hoje} className={campo} required />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Título
        <input name="titulo" className={campo} required minLength={3} placeholder="Ex.: O poder da gratidão" />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Roteiro / texto
        <textarea name="texto" rows={8} className={campo} placeholder="Quebra-gelo, louvor, palavra, perguntas, oração…" />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Link do PDF (opcional)
        <input name="arquivo" type="url" className={campo} placeholder="https://…" />
      </label>
      {estado?.erro && <p className="text-sm text-red-700">{estado.erro}</p>}
      <Enviar pendente={pendente} texto="Publicar e avisar os líderes" />
    </form>
  );
}

export function FormNovaCelula({ estruturas }: { estruturas: Estrutura[] }) {
  const [estado, acao, pendente] = useActionState<Resultado | null, FormData>(criarCelula, null);
  return (
    <form action={acao} className="flex flex-col gap-3">
      <label className="flex flex-col gap-1 text-sm">
        Rede
        <select name="estrutura" className={campo} required>
          {estruturas.map((e) => <option key={e.id} value={e.id}>{e.nome}</option>)}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Nome da célula
        <input name="nome" className={campo} required minLength={2} />
      </label>
      <div className="grid grid-cols-2 gap-2">
        <label className="flex flex-col gap-1 text-sm">
          Dia
          <select name="dia" className={campo} defaultValue="3">
            {DIAS.map((d, i) => <option key={i} value={i}>{d}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Horário
          <input type="time" name="horario" className={campo} defaultValue="20:00" required />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Bairro
          <input name="bairro" className={campo} />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Cidade
          <input name="cidade" className={campo} />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Sexo
          <select name="sexo" className={campo} defaultValue="">
            <option value="">Misto</option>
            <option value="M">Masculina</option>
            <option value="F">Feminina</option>
          </select>
        </label>
        <div className="flex flex-col gap-1 text-sm">
          Faixa etária
          <div className="flex items-center gap-1">
            <input name="idadeMin" type="number" min={0} max={120} className={`${campo} w-full`} placeholder="de" />
            <input name="idadeMax" type="number" min={0} max={120} className={`${campo} w-full`} placeholder="até" />
          </div>
        </div>
      </div>
      <fieldset className="flex flex-col gap-2 rounded-xl border border-slate-200 p-3">
        <legend className="px-1 text-sm font-medium">Líder</legend>
        <input name="liderNome" className={campo} placeholder="Nome" required minLength={2} />
        <input name="liderTelefone" className={campo} placeholder="WhatsApp com DDD" inputMode="tel" />
        <p className="text-xs text-slate-500">Se o líder já participa de outra célula, ele sai dela e a nova fica registrada como multiplicação.</p>
      </fieldset>
      {estado?.erro && <p className="text-sm text-red-700">{estado.erro}</p>}
      <Enviar pendente={pendente} texto="Criar célula" />
    </form>
  );
}

export function FormAdicionarPessoa({ celulaId }: { celulaId: string }) {
  const [estado, acao, pendente] = useActionState<Resultado | null, FormData>(adicionarPessoa, null);
  return (
    <form action={acao} className="flex flex-col gap-2 rounded-xl border border-dashed border-slate-300 p-3 text-sm">
      <input type="hidden" name="celulaId" value={celulaId} />
      <div className="flex gap-2">
        <input name="nome" className={`${campo} flex-1`} placeholder="Nome" required minLength={2} />
        <input name="telefone" className={`${campo} w-36`} placeholder="WhatsApp" inputMode="tel" />
      </div>
      <div className="flex gap-2">
        <select name="funcao" className={`${campo} flex-1`} defaultValue="membro">
          <option value="membro">Membro</option>
          <option value="frequentador">Frequentador</option>
          <option value="anfitriao">Anfitrião</option>
          <option value="lider_treinamento">Líder em treinamento</option>
        </select>
        <button disabled={pendente} className="rounded-lg bg-slate-900 px-4 text-white disabled:opacity-60">
          {pendente ? "…" : "Adicionar"}
        </button>
      </div>
      {estado?.erro && <p className="text-red-700">{estado.erro}</p>}
      {estado?.ok && <p className="text-emerald-700">Adicionado.</p>}
    </form>
  );
}
