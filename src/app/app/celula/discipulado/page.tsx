import { Carregando, Vazio } from "@/components/ui";
import { AcaoSegura } from "@/components/acao-segura";
import { Dia } from "@/components/app/capa";
import { Avatar } from "@/components/avatar";
import { Icone } from "@/components/icone";
import { diaDe, horaDe, semanaCheia } from "@/lib/app/datas";
import { Suspense } from "react";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { exigirLogin } from "@/lib/auth";
import { concluirModulo, registrarDiscipulado } from "@/modulos/celulas/acoes-crescimento";
import { FormNovoDiscipulo } from "@/modulos/celulas/form-crescimento";
import { Cabecalho, agoraMs } from "@/modulos/celulas/ui";

export const metadata = { title: "Discipulado" };

export default function DiscipuladoPage() {
  return (
    <>
      <Cabecalho titulo="Meus discípulos" voltar="/app/celula" />
      <Suspense fallback={<Carregando />}>
        <Lista />
      </Suspense>
    </>
  );
}

type D = {
  id: string;
  desde: string;
  pessoas: { nome: string; telefone: string | null };
  trilha_etapas: { nome: string; livro: string | null } | null;
  discipulado_encontros: { inicio: string; realizado: boolean }[];
};

async function Lista() {
  const eu = (await exigirLogin()).pessoaId;
  const { data } = await supabaseAdmin()
    .from("discipulados")
    .select("id, desde, pessoas!discipulados_discipulo_id_fkey(nome, telefone), trilha_etapas(nome, livro), discipulado_encontros(inicio, realizado)")
    .eq("discipulador_id", eu)
    .is("ate", null);
  const agora = agoraMs();
  const lista = ((data ?? []) as unknown as D[]).map((d) => {
    const proximo = d.discipulado_encontros.filter((e) => !e.realizado && new Date(e.inicio).getTime() > agora).map((e) => e.inicio).sort()[0];
    return { ...d, proximo };
  });

  return (
    <>
      {lista.length === 0 && <Vazio>Ninguém ainda</Vazio>}
      {lista.map((d) => (
        <section key={d.id} className="bloco flex flex-col gap-4">
          <div className="flex items-center gap-3">
            <Avatar nome={d.pessoas.nome} />
            <div className="min-w-0 flex-1"><strong className="block text-[17px]">{d.pessoas.nome}</strong><span className="text-sm text-suave">{[d.trilha_etapas?.nome ?? "Trilha concluída", d.trilha_etapas?.livro].filter(Boolean).join(", ")}</span></div>
            {d.trilha_etapas && (
              <form action={concluirModulo}><input type="hidden" name="discipuladoId" value={d.id} /><AcaoSegura icone="feito" rotulo="Concluir módulo" tom="suave" /></form>
            )}
          </div>
          {d.proximo && <div className="flex items-center gap-3"><Dia data={d.proximo} /><strong>{semanaCheia(diaDe(d.proximo))}, {horaDe(d.proximo)}</strong></div>}
          <form action={registrarDiscipulado} className="flex gap-2">
            <input type="hidden" name="discipuladoId" value={d.id} />
            <input type="datetime-local" name="quando" className="campo min-w-0 flex-1" aria-label="Data do próximo encontro" />
            <button className="redondo claro !h-[50px] !w-[50px]" aria-label="Agendar"><Icone nome="agenda" /></button>
            <button name="agora" value="1" className="redondo !h-[50px] !w-[50px]" aria-label="Encontrei hoje"><Icone nome="salvar" /></button>
          </form>
        </section>
      ))}
      <div className="bloco"><FormNovoDiscipulo /></div>
    </>
  );
}
