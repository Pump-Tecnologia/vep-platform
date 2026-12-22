"use client";

import { useFormulario } from "@/components/usar-formulario";
import { botao, campo } from "@/components/ui";
import { salvarPessoa } from "./acoes";

export interface PessoaForm { id: string; nome: string; cpf: string | null; telefone: string | null; email: string | null; data_nascimento: string | null; sexo: string | null }

export function FormPessoa({ pessoa, igrejas }: { pessoa?: PessoaForm; igrejas: { id: string; nome: string; status: string }[] }) {
  const [r, acao, enviando] = useFormulario(salvarPessoa);
  const rotulo = "flex flex-col gap-1 text-sm text-slate-600";
  return (
    <form onSubmit={acao} className="grid gap-3 sm:grid-cols-2">
      {pessoa && <input type="hidden" name="id" value={pessoa.id} />}
      <label className={`${rotulo} sm:col-span-2`}>Nome completo<input name="nome" required minLength={3} defaultValue={pessoa?.nome} className={campo} /></label>
      <label className={rotulo}>Telefone com DDD<input name="telefone" inputMode="tel" defaultValue={pessoa?.telefone ?? ""} className={campo} /></label>
      <label className={rotulo}>E-mail<input name="email" type="email" defaultValue={pessoa?.email ?? ""} className={campo} /></label>
      <label className={rotulo}>CPF<input name="cpf" inputMode="numeric" defaultValue={pessoa?.cpf ?? ""} className={campo} /></label>
      <label className={rotulo}>Nascimento<input name="data_nascimento" type="date" defaultValue={pessoa?.data_nascimento ?? ""} className={campo} /></label>
      <label className={rotulo}>
        Sexo
        <select name="sexo" defaultValue={pessoa?.sexo ?? ""} className={campo}>
          <option value="">Não informado</option><option value="F">Feminino</option><option value="M">Masculino</option>
        </select>
      </label>
      {igrejas.map((i) => (
        <label key={i.id} className={rotulo}>
          {i.nome}
          <select name={`vinculo:${i.id}`} defaultValue={i.status} className={campo}>
            <option value="">Sem vínculo</option><option value="visitante">Visitante</option><option value="frequentador">Frequentador</option><option value="membro">Membro</option>
          </select>
        </label>
      ))}
      <div className="flex items-center gap-3 sm:col-span-2">
        <button disabled={enviando} className={botao}>{enviando ? "Salvando…" : "Salvar"}</button>
        {r?.erro && <p role="alert" className="text-sm text-red-700">{r.erro}</p>}
        {r?.ok && <p role="status" className="text-sm text-emerald-700">Salvo.</p>}
      </div>
    </form>
  );
}
