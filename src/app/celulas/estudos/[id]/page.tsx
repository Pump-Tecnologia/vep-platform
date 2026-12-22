import { Suspense } from "react";
import { notFound } from "next/navigation";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { pessoaAtualId } from "@/lib/celulas/sessao";
import { Cabecalho, SemLogin } from "../../ui";

export const metadata = { title: "Estudo" };

export default function EstudoPage({ params }: PageProps<"/celulas/estudos/[id]">) {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-4 p-4 sm:p-6">
      <Suspense fallback={<p className="text-slate-500">Carregando…</p>}>
        <Estudo params={params} />
      </Suspense>
    </main>
  );
}

async function Estudo({ params }: { params: PageProps<"/celulas/estudos/[id]">["params"] }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  if (!(await pessoaAtualId())) return <SemLogin />;
  const { data: e } = await supabaseAdmin()
    .from("estudos")
    .select("titulo, texto, arquivo_url, semana")
    .eq("id", id)
    .eq("publicado", true)
    .maybeSingle();
  if (!e) notFound();
  return (
    <>
      <Cabecalho titulo={e.titulo} voltar="/celulas" />
      <p className="-mt-2 text-sm text-slate-500">
        Semana de {new Date(e.semana + "T12:00:00").toLocaleDateString("pt-BR", { day: "2-digit", month: "long" })}
      </p>
      {e.arquivo_url && (
        <a href={e.arquivo_url} target="_blank" rel="noreferrer" className="rounded-xl bg-slate-900 p-3 text-center font-medium text-white">
          Abrir PDF do estudo
        </a>
      )}
      {e.texto && <article className="whitespace-pre-wrap rounded-xl border border-slate-200 bg-white p-4 leading-relaxed">{e.texto}</article>}
    </>
  );
}
