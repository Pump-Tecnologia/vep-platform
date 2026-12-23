import { Suspense } from "react";
import { notFound } from "next/navigation";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { exigirLogin } from "@/lib/auth";
import { Cabecalho } from "@/modulos/celulas/ui";

export const metadata = { title: "Estudo" };

export default function EstudoPage({ params }: PageProps<"/app/estudos/[id]">) {
  return (
    <>
      <Suspense fallback={<p className="text-slate-500">Carregando…</p>}>
        <Estudo params={params} />
      </Suspense>
    </>
  );
}

async function Estudo({ params }: { params: PageProps<"/app/estudos/[id]">["params"] }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  await exigirLogin();
  const { data: e } = await supabaseAdmin()
    .from("estudos")
    .select("titulo, texto, arquivo_url, semana")
    .eq("id", id)
    .eq("publicado", true)
    .maybeSingle();
  if (!e) notFound();
  return (
    <>
      <Cabecalho titulo={e.titulo} voltar="/app/celula" />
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
