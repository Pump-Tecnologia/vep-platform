"use client";

import { Acao } from "@/components/acao";
import { useFormulario } from "@/components/usar-formulario";
import { salvarPerfil, type Resultado } from "@/modulos/app/acoes";

export function FormPerfil({ p }: { p: { nome: string; telefone: string | null; cpf: string | null; data_nascimento: string | null; sexo: "M" | "F" | null } }) {
  const [r, enviar, enviando] = useFormulario<Resultado>(salvarPerfil);
  return (
    <form onSubmit={enviar} className="superficie flex flex-col gap-3 rounded-xl p-5">
      <label className="rotulado">Nome completo<input name="nome" required className="campo" defaultValue={p.nome} /></label>
      <label className="rotulado">WhatsApp<input name="telefone" required inputMode="tel" className="campo" defaultValue={p.telefone ?? ""} /></label>
      <div className="grid grid-cols-2 gap-3">
        <label className="rotulado">Nascimento<input name="data_nascimento" type="date" className="campo" defaultValue={p.data_nascimento ?? ""} /></label>
        <label className="rotulado">Sexo<select name="sexo" className="campo" defaultValue={p.sexo ?? ""}><option value="" /><option value="F">Feminino</option><option value="M">Masculino</option></select></label>
      </div>
      <label className="rotulado">CPF{p.cpf ? <input readOnly className="campo opacity-70" value={`•••.•••.${p.cpf.slice(6, 9)}-${p.cpf.slice(9)}`} /> : <input name="cpf" inputMode="numeric" className="campo" />}</label>
      {r?.erro && <p role="alert" className="text-sm text-erro">{r.erro}</p>}
      <Acao disabled={enviando} icone={r?.ok ? "todos" : "salvar"} rotulo={r?.ok ? "Salvo" : "Salvar"} className="self-end" />
    </form>
  );
}
