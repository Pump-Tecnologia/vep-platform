"use client";

import { Acao, AcaoAbre } from "@/components/acao";
import { AcaoSegura } from "@/components/acao-segura";
import { useFormulario } from "@/components/usar-formulario";
import { campo } from "@/components/ui";
import { AREAS } from "@/lib/permissoes";
import { concederAcesso, criarLogin, excluirPerfil, revogarAcesso, salvarIgreja, salvarLembrete, salvarPerfil, type Resultado } from "./acoes";

const Retorno = ({ r }: { r: Resultado }) =>
  r?.erro ? <p role="alert" className="text-sm text-erro">{r.erro}</p> : r?.aviso ? <p role="status" className="text-sm text-ok">{r.aviso}</p> : null;

type Opcao = { id: string; nome: string };

export function FormAcesso({ perfis, igrejas, todas }: { perfis: Opcao[]; igrejas: Opcao[]; todas: boolean }) {
  const [r, acao, enviando] = useFormulario(concederAcesso, true);
  return (
    <form onSubmit={acao} className="flex flex-col gap-2">
      <div className="grid gap-2 sm:grid-cols-[2fr_1fr_1fr_auto]">
        <input name="pessoa" required minLength={3} placeholder="Telefone, e-mail ou nome completo" className={campo} aria-label="Pessoa" />
        <select name="perfil" required defaultValue="" className={campo} aria-label="Perfil"><option value="" disabled>Perfil</option>{perfis.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}</select>
        <select name="igreja" className={campo} aria-label="Onde">
          {igrejas.map((i) => <option key={i.id} value={i.id}>{i.nome}</option>)}
          {todas && <option value="">Todas as igrejas</option>}
        </select>
        <Acao disabled={enviando} icone="mais" rotulo="Dar acesso" />
      </div>
      <Retorno r={r} />
    </form>
  );
}

export function Revogar({ id }: { id: string }) {
  const [r, acao, enviando] = useFormulario(revogarAcesso);
  return (
    <form onSubmit={acao}>
      <input type="hidden" name="id" value={id} />
      <AcaoSegura disabled={enviando} icone="retirar" rotulo="Retirar acesso" tom="perigo" />
      <Retorno r={r} />
    </form>
  );
}

export function CriarLogin({ pessoaId, email }: { pessoaId: string; email: string | null }) {
  const [r, acao, enviando] = useFormulario(criarLogin);
  if (r?.ok) return <Retorno r={r} />;
  return (
    <details className="text-sm">
      <AcaoAbre icone="login" rotulo="Sem login: criar" />
      <form onSubmit={acao} className="mt-2 flex flex-wrap gap-2">
        <input type="hidden" name="pessoa" value={pessoaId} />
        <input name="email" type="email" required defaultValue={email ?? ""} placeholder="E-mail" className={campo} aria-label="E-mail do login" />
        <Acao disabled={enviando} icone="login" rotulo="Criar login" tom="suave" />
      </form>
      <Retorno r={r} />
    </details>
  );
}

export function FormPerfil({ org, perfil }: { org: string; perfil?: { id: string; nome: string; descricao: string | null; acesso_total: boolean; permissoes: string[] } }) {
  const [r, acao, enviando] = useFormulario(salvarPerfil);
  const [rx, excluir, excluindo] = useFormulario(excluirPerfil);
  return (
    <div className="flex flex-col gap-4">
      <form onSubmit={acao} className="flex flex-col gap-4">
        <input type="hidden" name="org" value={org} />
        {perfil && <input type="hidden" name="id" value={perfil.id} />}
        <div className="grid gap-2 sm:grid-cols-[1fr_2fr]">
          <input name="nome" required minLength={2} defaultValue={perfil?.nome} placeholder="Nome do perfil" className={campo} aria-label="Nome" />
          <input name="descricao" defaultValue={perfil?.descricao ?? ""} placeholder="Pra que serve (opcional)" className={campo} aria-label="Descrição" />
        </div>
        {perfil?.acesso_total ? (
          <p className="rounded-xl superficie p-4 text-sm text-suave">Vê e faz tudo</p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {AREAS.map((a) => (
              <fieldset key={a.id} className="rounded-xl superficie p-5">
                <legend className="contents"><span className="mb-2 block font-semibold">{a.nome}</span></legend>
                {a.acoes.map((c) => (
                  <label key={c.id} className="flex items-start gap-2 py-1 text-sm">
                    <input type="checkbox" name="permissao" value={`${a.id}.${c.id}`} defaultChecked={perfil?.permissoes.includes(`${a.id}.${c.id}`)} />
                    {c.nome}
                  </label>
                ))}
              </fieldset>
            ))}
          </div>
        )}
        <Retorno r={r} />
        <Acao disabled={enviando} icone="salvar" rotulo="Salvar perfil" />
      </form>
      {perfil && !perfil.acesso_total && (
        <form onSubmit={excluir}>
          <input type="hidden" name="id" value={perfil.id} />
          <AcaoSegura disabled={excluindo} icone="remover" rotulo="Excluir perfil" tom="perigo" />
          <Retorno r={rx} />
        </form>
      )}
    </div>
  );
}

export function FormIgreja({ igreja }: { igreja?: { id: string; nome: string; cidade: string | null; uf: string | null; endereco: string | null; pix_chave: string | null; pix_nome: string | null; youtube_url: string | null; instagram_url: string | null } }) {
  const [r, acao, enviando] = useFormulario(salvarIgreja, !igreja);
  return (
    <form onSubmit={acao} className="flex flex-col gap-2">
      {igreja && <input type="hidden" name="id" value={igreja.id} />}
      <div className="grid gap-2 sm:grid-cols-[2fr_1fr_5rem_auto]">
        <input name="nome" required minLength={3} defaultValue={igreja?.nome} placeholder="Nome" className={campo} aria-label="Nome" />
        <input name="cidade" defaultValue={igreja?.cidade ?? ""} placeholder="Cidade" className={campo} aria-label="Cidade" />
        <input name="uf" maxLength={2} defaultValue={igreja?.uf ?? ""} placeholder="UF" className={campo} aria-label="UF" />
        <Acao disabled={enviando} icone={igreja ? "salvar" : "mais"} rotulo={igreja ? "Salvar" : "Criar igreja"} tom={igreja ? "suave" : "cheio"} />
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <input name="endereco" maxLength={200} defaultValue={igreja?.endereco ?? ""} placeholder="Endereço" className={`${campo} sm:col-span-2`} aria-label="Endereço" />
        <input name="pix_chave" maxLength={140} defaultValue={igreja?.pix_chave ?? ""} placeholder="Chave PIX" className={campo} aria-label="Chave PIX" />
        <input name="pix_nome" maxLength={120} defaultValue={igreja?.pix_nome ?? ""} placeholder="Nome no PIX" className={campo} aria-label="Nome no PIX" />
        <input name="youtube_url" type="url" maxLength={300} defaultValue={igreja?.youtube_url ?? ""} placeholder="Link do YouTube" className={campo} aria-label="Link do YouTube" />
        <input name="instagram_url" type="url" maxLength={300} defaultValue={igreja?.instagram_url ?? ""} placeholder="Link do Instagram" className={campo} aria-label="Link do Instagram" />
      </div>
      <Retorno r={r} />
    </form>
  );
}

export function FormLembrete({ igreja, regra }: { igreja: string; regra: { codigo: string; titulo: string; corpo: string; ativa: boolean } }) {
  const [r, acao, enviando] = useFormulario(salvarLembrete);
  return (
    <form onSubmit={acao} className="flex flex-col gap-2">
      <input type="hidden" name="igreja" value={igreja} />
      <input type="hidden" name="codigo" value={regra.codigo} />
      <input name="titulo" required defaultValue={regra.titulo} className={campo} aria-label="Título" />
      <textarea name="corpo" required rows={2} defaultValue={regra.corpo} className={campo} aria-label="Texto" />
      <div className="flex items-center justify-between gap-2">
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="ativa" value="1" defaultChecked={regra.ativa} /> Ligado</label>
        <Acao disabled={enviando} icone="salvar" rotulo="Salvar" tom="suave" />
      </div>
      <Retorno r={r} />
    </form>
  );
}
