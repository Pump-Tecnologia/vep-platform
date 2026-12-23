"use client";

import { Acao } from "@/components/acao";
import { useFormulario } from "@/components/usar-formulario";
import { concluirCadastro, type Resultado } from "@/modulos/app/acoes";

export function FormBemVindo({ igrejas }: { igrejas: { id: string; nome: string; cidade: string | null }[] }) {
  const [r, enviar, enviando] = useFormulario<Resultado>(concluirCadastro);
  return (
    <form onSubmit={enviar} className="flex flex-col gap-4">
      <label className="flex flex-col gap-1 text-suave">Nome completo<input name="nome" required minLength={3} autoComplete="name" className="campo" /></label>
      <label className="flex flex-col gap-1 text-suave">WhatsApp<input name="telefone" required inputMode="tel" autoComplete="tel-national" placeholder="(33) 99999-9999" className="campo" /></label>
      {igrejas.length === 1
        ? <input type="hidden" name="igreja" value={igrejas[0].id} />
        : <label className="flex flex-col gap-1 text-suave">Igreja<select name="igreja" required defaultValue="" className="campo"><option value="" disabled />{igrejas.map((i) => <option key={i.id} value={i.id}>{i.nome}{i.cidade ? `, ${i.cidade}` : ""}</option>)}</select></label>}
      {r?.erro && <p role="alert" className="text-erro">{r.erro}</p>}
      <Acao disabled={enviando} icone="entrar" rotulo="Continuar" className="acao-grande" />
    </form>
  );
}
