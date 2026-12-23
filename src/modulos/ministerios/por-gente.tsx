"use client";

import { Acao, AcaoAbre } from "@/components/acao";
import { useFormulario } from "@/components/usar-formulario";
import { criarMinisterio, porNoMinisterio } from "./acoes";

/** Acha quem já está no cadastro; com nome e WhatsApp novos, cadastra na hora. */
export function PorGente({ ministerios }: { ministerios: { id: string; nome: string }[] }) {
  const [r, salvar, salvando] = useFormulario(porNoMinisterio, true);
  return (
    <details className="abre">
      <AcaoAbre icone="mais" rotulo="Pôr alguém" tom="cheio" />
      <form onSubmit={salvar} className="mt-4 flex flex-wrap gap-2">
        {ministerios.length === 1 ? <input type="hidden" name="ministerioId" value={ministerios[0].id} /> : (
          <select name="ministerioId" required aria-label="Ministério" className="campo">{ministerios.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}</select>
        )}
        <input name="nome" required minLength={3} placeholder="Nome" aria-label="Nome" className="campo min-w-0 flex-1 basis-52" />
        <input name="telefone" inputMode="tel" placeholder="WhatsApp" aria-label="WhatsApp" className="campo w-44" />
        <select name="funcao" defaultValue="membro" aria-label="Papel" className="campo"><option value="membro">Integrante</option><option value="auxiliar">Auxiliar</option><option value="lider">Líder</option></select>
        <Acao disabled={salvando} icone="salvar" rotulo="Salvar" />
        {r && <p role="status" className={`w-full ${r.ok ? "text-ok" : "text-erro"}`}>{r.ok ? "Pronto" : r.erro}</p>}
      </form>
    </details>
  );
}

export function NovoMinisterio({ igrejas }: { igrejas: { id: string; nome: string }[] }) {
  const [r, criar, criando] = useFormulario(criarMinisterio);
  return (
    <details className="abre">
      <AcaoAbre icone="mais" rotulo="Novo ministério" tom="cheio" />
      <form onSubmit={criar} className="mt-4 flex flex-wrap items-center gap-2">
        {igrejas.length === 1 ? <input type="hidden" name="igreja" value={igrejas[0].id} /> : (
          <select name="igreja" required aria-label="Igreja" className="campo">{igrejas.map((i) => <option key={i.id} value={i.id}>{i.nome}</option>)}</select>
        )}
        <input name="nome" required minLength={3} maxLength={60} placeholder="Nome do ministério" aria-label="Nome do ministério" className="campo min-w-0 flex-1 basis-52" />
        <input name="lider" placeholder="Líder (nome ou telefone)" aria-label="Líder" className="campo min-w-0 flex-1 basis-52" />
        <label className="flex items-center gap-2"><input type="checkbox" name="repertorio" value="1" /> Tem músicas</label>
        <Acao disabled={criando} icone="salvar" rotulo="Criar" />
        {r?.erro && <p role="alert" className="w-full text-erro">{r.erro}</p>}
      </form>
    </details>
  );
}
