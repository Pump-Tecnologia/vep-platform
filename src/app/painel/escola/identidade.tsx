"use client";

import { Acao } from "@/components/acao";
import { useFormulario } from "@/components/usar-formulario";
import { salvarIdentidadeEscola } from "@/modulos/identidade/acoes";
import { CampoIdentidade } from "@/modulos/identidade/campo";

export function IdentidadeEscola({ escola }: { escola: { id: string; nome: string; cor: string | null; capa_url: string | null } }) {
  const [r, enviar, salvando] = useFormulario(salvarIdentidadeEscola);
  return (
    <form onSubmit={enviar} className="flex flex-wrap items-end gap-3">
      <input type="hidden" name="id" value={escola.id} />
      <CampoIdentidade cor={escola.cor} imagem={escola.capa_url}><strong className="text-lg">{escola.nome}</strong></CampoIdentidade>
      <Acao disabled={salvando} icone="salvar" rotulo={`Salvar ${escola.nome}`} />
      {r?.erro && <p role="alert" className="w-full text-sm text-erro">{r.erro}</p>}
      {r?.ok && <p role="status" className="w-full text-sm text-ok">Salvo</p>}
    </form>
  );
}
