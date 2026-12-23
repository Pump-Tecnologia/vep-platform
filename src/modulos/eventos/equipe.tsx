"use client";

import { Acao, AcaoAbre } from "@/components/acao";
import { AcaoSegura } from "@/components/acao-segura";
import { Avatar } from "@/components/avatar";
import { useFormulario } from "@/components/usar-formulario";
import { linkWhats } from "@/lib/format";
import { salvarEquipe, tirarDaEquipe } from "./acoes";

export function Equipe({ eventoId, equipe, edita }: { eventoId: string; equipe: { id: string; nome: string; telefone: string | null; papel: string }[]; edita: boolean }) {
  const [r, salvar, salvando] = useFormulario(salvarEquipe, true);
  return (
    <section className="lado">
      <h2>Equipe</h2>
      <ul className="linhas">
        {equipe.map((p) => (
          <li key={p.id}>
            <Avatar nome={p.nome} />
            <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{p.nome}</span><span className="block truncate text-sm text-suave">{p.papel}</span></span>
            {p.telefone && <Acao href={linkWhats(p.telefone)} externo icone="whatsapp" rotulo={`Chamar ${p.nome}`} tom="suave" />}
            {edita && <form action={tirarDaEquipe}><input type="hidden" name="evento_id" value={eventoId} /><input type="hidden" name="pessoa_id" value={p.id} /><AcaoSegura icone="retirar" rotulo="Tirar" tom="perigo" /></form>}
          </li>
        ))}
      </ul>
      {edita && (
        <details className="lado-abre">
          <AcaoAbre icone="mais" rotulo="Pôr na equipe" />
          <form onSubmit={salvar} className="mt-3 flex flex-col gap-2">
            <input type="hidden" name="evento_id" value={eventoId} />
            <input name="pessoa" required placeholder="Nome ou telefone" aria-label="Pessoa" className="campo" />
            <div className="flex gap-2"><input name="papel" required placeholder="Do que cuida" aria-label="Do que cuida" className="campo min-w-0 flex-1" /><Acao disabled={salvando} icone="salvar" rotulo="Salvar" /></div>
            {r?.erro && <p className="text-sm text-erro" role="alert">{r.erro}</p>}
          </form>
        </details>
      )}
    </section>
  );
}
