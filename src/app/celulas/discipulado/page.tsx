import { Suspense } from "react";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { pessoaAtualId } from "@/lib/celulas/sessao";
import { concluirModulo, registrarDiscipulado } from "../acoes-crescimento";
import { FormNovoDiscipulo } from "../form-crescimento";
import { Cabecalho, SemLogin, agoraMs, quando } from "../ui";

export const metadata = { title: "Discipulado" };

export default function DiscipuladoPage() {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-4 p-4 sm:p-6">
      <Cabecalho titulo="Meus discípulos" voltar="/celulas" />
      <Suspense fallback={<p className="text-slate-500">Carregando…</p>}>
        <Lista />
      </Suspense>
    </main>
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
  const eu = await pessoaAtualId();
  if (!eu) return <SemLogin />;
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
      {lista.length === 0 && <p className="text-slate-600">Você ainda não discipula ninguém.</p>}
      {lista.map((d) => (
        <section key={d.id} className={`flex flex-col gap-2 rounded-xl border bg-white p-3 text-sm ${!d.proximo && d.dias > 21 ? "border-red-200" : "border-slate-200"}`}>
          <div className="flex justify-between">
            <span className="font-medium">{d.pessoas.nome}</span>
            <span className="text-slate-500">{d.trilha_etapas?.nome ?? "Trilha concluída"}</span>
          </div>
          <p className="text-slate-600">
            {d.ultimo ? `Último encontro há ${d.dias} dias` : "Nenhum encontro ainda"}
            {d.proximo && ` · próximo ${quando(d.proximo)}`}
            {d.trilha_etapas?.livro && ` · ${d.trilha_etapas.livro}`}
          </p>
          <form action={registrarDiscipulado} className="flex flex-wrap items-center gap-2">
            <input type="hidden" name="discipuladoId" value={d.id} />
            <input type="datetime-local" name="quando" className="rounded-lg border border-slate-300 p-1.5" aria-label="Data do próximo encontro" />
            <button className="rounded-lg border border-slate-300 px-3 py-1.5">Agendar</button>
            <button name="agora" value="1" className="rounded-lg bg-slate-900 px-3 py-1.5 text-white">Encontrei hoje</button>
          </form>
          {d.trilha_etapas && (
            <form action={concluirModulo}>
              <input type="hidden" name="discipuladoId" value={d.id} />
              <button className="text-emerald-700">✓ Marcar {d.trilha_etapas.nome} como concluído</button>
            </form>
          )}
        </section>
      ))}
      <FormNovoDiscipulo />
    </>
  );
}
