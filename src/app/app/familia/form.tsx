"use client";

import { Acao } from "@/components/acao";
import { AcaoSegura } from "@/components/acao-segura";
import { Avatar } from "@/components/avatar";
import { Icone } from "@/components/icone";
import { useFormulario } from "@/components/usar-formulario";
import type { Dependente } from "@/lib/app/membro";
import { salvarDependente, tirarDependente, type Resultado } from "@/modulos/app/acoes";

function idade(nasc: string) {
  const n = new Date(`${nasc}T12:00:00`), h = new Date();
  const anos = h.getFullYear() - n.getFullYear() - (h.getMonth() < n.getMonth() || (h.getMonth() === n.getMonth() && h.getDate() < n.getDate()) ? 1 : 0);
  return anos < 1 ? "menos de 1 ano" : anos === 1 ? "1 ano" : `${anos} anos`;
}

export function FormDependente({ d, aberto }: { d?: Dependente; aberto?: boolean }) {
  const [r, enviar, enviando] = useFormulario<Resultado>(salvarDependente);
  return (
    <details className="superficie rounded-xl" open={aberto}>
      <summary className="toque">
        {d ? <Avatar nome={d.nome} /> : <span className="ladrilho"><Icone nome="mais" /></span>}
        <div><strong>{d?.nome ?? "Filho ou filha"}</strong>{d?.data_nascimento && <small suppressHydrationWarning>{idade(d.data_nascimento)}</small>}</div>
        <Icone nome={d ? "editar" : "seta"} />
      </summary>
      <form onSubmit={enviar} className="flex flex-col gap-3 px-4 pb-4 pt-1">
        <input type="hidden" name="id" value={d?.id ?? ""} />
        <label className="rotulado">Nome completo<input name="nome" required className="campo" defaultValue={d?.nome} /></label>
        <div className="grid grid-cols-2 gap-3">
          <label className="rotulado">Nascimento<input name="data_nascimento" type="date" required className="campo" defaultValue={d?.data_nascimento ?? ""} /></label>
          <label className="rotulado">Sexo<select name="sexo" required className="campo" defaultValue={d?.sexo ?? ""}><option value="" /><option value="F">Menina</option><option value="M">Menino</option></select></label>
          <label className="rotulado">CPF (se tiver)<input name="cpf" inputMode="numeric" className="campo" defaultValue={d?.cpf ?? ""} /></label>
          <label className="rotulado">Você é<input name="parentesco" required list="parentescos" className="campo" placeholder="Mãe, pai, avó" defaultValue={d?.parentesco} /></label>
        </div>
        <datalist id="parentescos"><option value="Mãe" /><option value="Pai" /><option value="Avó" /><option value="Avô" /><option value="Tia" /><option value="Tio" /></datalist>
        {r?.erro && <p role="alert" className="text-sm text-erro">{r.erro}</p>}
        <Acao disabled={enviando} icone={r?.ok ? "todos" : "salvar"} rotulo={r?.ok ? "Salvo" : "Salvar"} className="self-end" />
      </form>
      {d && <form action={tirarDependente} className="-mt-15 mb-4 ml-4 w-max"><input type="hidden" name="id" value={d.id} /><AcaoSegura icone="remover" rotulo="Tirar da família" /></form>}
    </details>
  );
}
