import { Carregando } from "@/components/ui";
import { Acao } from "@/components/acao";
import { Suspense } from "react";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { exigirLogin } from "@/lib/auth";
import { concluirModulo, registrarDiscipulado } from "@/modulos/celulas/acoes-crescimento";
import { FormNovoDiscipulo } from "@/modulos/celulas/form-crescimento";
import { Cabecalho, agoraMs, quando } from "@/modulos/celulas/ui";

export const metadata = { title: "Discipulado" };

export default function DiscipuladoPage() {
  return (
    <>
      <Cabecalho titulo="Meus discípulos" arte="lideres" voltar="/app/celula" />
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
    const feitos = d.discipulado_encontros.filter((e) => e.realizado).map((e) => e.inicio).sort();
    const proximo = d.discipulado_encontros.filter((e) => !e.realizado && new Date(e.inicio).getTime() > agora).map((e) => e.inicio).sort()[0];
    const ultimo = feitos.at(-1);
    const dias = Math.floor((agora - new Date(ultimo ?? d.desde).getTime()) / 864e5);
    return { ...d, proximo, ultimo, dias };
  });

  return (
    <>
      {lista.length === 0 && <p className="text-suave">Você ainda não discipula ninguém.</p>}
      {lista.map((d) => (
        <section key={d.id} className={`flex flex-col gap-2 rounded-xl superficie px-5 py-4 text-sm`}>
          <div className="flex justify-between">
            <span className="font-medium">{d.pessoas.nome}</span>
            <span className="text-suave">{d.trilha_etapas?.nome ?? "Trilha concluída"}</span>
          </div>
          <p className="text-suave">
            {d.ultimo ? `Último encontro há ${d.dias} dias` : "Nenhum encontro ainda"}
            {d.proximo && ` · próximo ${quando(d.proximo)}`}
            {d.trilha_etapas?.livro && ` · ${d.trilha_etapas.livro}`}
          </p>
          <form action={registrarDiscipulado} className="flex flex-wrap items-center gap-2">
            <input type="hidden" name="discipuladoId" value={d.id} />
            <input type="datetime-local" name="quando" className="campo" aria-label="Data do próximo encontro" />
            <Acao icone="agenda" rotulo="Agendar" tom="suave" />
            <Acao name="agora" value="1" icone="confirmar" rotulo="Encontrei hoje" />
          </form>
          {d.trilha_etapas && (
            <form action={concluirModulo}>
              <input type="hidden" name="discipuladoId" value={d.id} />
              <Acao icone="feito" rotulo={`Marcar ${d.trilha_etapas.nome} como concluído`} tom="suave" />
            </form>
          )}
        </section>
      ))}
      <FormNovoDiscipulo />
    </>
  );
}
