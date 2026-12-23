"use client";

import { Acao } from "@/components/acao";
import { useFormulario } from "@/components/usar-formulario";
import { avaliarSaude, matricular, novoDiscipulo, type Resultado } from "./acoes-crescimento";

const campo = "campo";

function NomeTelefone({ acao, oculto, botao }: { acao: (s: Resultado, fd: FormData) => Promise<Resultado>; oculto?: Record<string, string>; botao: string }) {
  const [estado, enviar, pendente] = useFormulario(acao, true);
  return (
    <form onSubmit={enviar} className="flex flex-col gap-2">
      {oculto && Object.entries(oculto).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <div className="flex gap-2">
        <input name="nome" required minLength={2} placeholder="Nome" className={`${campo} flex-1`} />
        <input name="telefone" required inputMode="tel" placeholder="WhatsApp" className={`${campo} w-36`} />
        <Acao disabled={pendente} icone="mais" rotulo={botao} />
      </div>
      {estado?.erro && <p className="text-sm text-erro">{estado.erro}</p>}
    </form>
  );
}

export const FormNovoDiscipulo = () => <NomeTelefone acao={novoDiscipulo} botao="Adicionar" />;
export const FormMatricula = ({ turmaId }: { turmaId: string }) => (
  <NomeTelefone acao={matricular} oculto={{ turmaId }} botao="Matricular" />
);

export function FormAvaliacao({ pessoaId, criterios }: { pessoaId: string; criterios: { id: string; nome: string }[] }) {
  const [estado, enviar, pendente] = useFormulario(avaliarSaude);
  return (
    <form onSubmit={enviar} className="flex flex-col gap-2 rounded-xl superficie px-5 py-4 text-sm">
      <input type="hidden" name="pessoaId" value={pessoaId} />
      <h2 className="font-medium">Avaliar (0 a 10)</h2>
      {criterios.map((c) => (
        <label key={c.id} className="flex items-center justify-between gap-2">
          {c.nome}
          <input name={`nota:${c.id}`} type="number" min={0} max={10} step={0.5} className={`${campo} w-20`} />
        </label>
      ))}
      <textarea name="observacao" rows={2} placeholder="Observação (opcional)" className={campo} />
      {estado?.erro && <p className="text-erro">{estado.erro}</p>}
      {estado?.ok && <p className="text-ok">Avaliação salva.</p>}
      <Acao disabled={pendente} icone="salvar" rotulo="Salvar" />
    </form>
  );
}
