"use client";

import { useFormulario } from "@/components/usar-formulario";
import { botao, campo } from "@/components/ui";
import { criarTurma } from "./acoes";

const DIAS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];

export function FormTurma({ niveis }: { niveis: { id: string; nome: string }[] }) {
  const [estado, acao, salvando] = useFormulario(criarTurma, true);
  const rotulo = "flex flex-col gap-1 text-sm";
  return (
    <form onSubmit={acao} className="grid gap-3 pt-3 sm:grid-cols-3">
      <label className={rotulo}>Nível<select name="nivel" className={campo}>{niveis.map((n) => <option key={n.id} value={n.id}>{n.nome}</option>)}</select></label>
      <label className={`${rotulo} sm:col-span-2`}>Nome da turma<input name="nome" required minLength={2} className={campo} /></label>
      <label className={rotulo}>Começa em<input name="inicio" type="date" required className={campo} /></label>
      <label className={rotulo}>Dia<select name="dia" className={campo} defaultValue="2">{DIAS.map((d, i) => <option key={d} value={i}>{d}</option>)}</select></label>
      <label className={rotulo}>Horário<input name="horario" type="time" required defaultValue="19:30" className={campo} /></label>
      <label className={`${rotulo} sm:col-span-2`}>Professor (telefone ou nome completo)<input name="professor" className={campo} /></label>
      <label className={rotulo}>Local<input name="local" className={campo} /></label>
      {estado?.erro && <p className="text-sm text-red-700 sm:col-span-3">{estado.erro}</p>}
      <button disabled={salvando} className={`${botao} justify-self-start`}>{salvando ? "Criando…" : "Criar turma"}</button>
    </form>
  );
}
