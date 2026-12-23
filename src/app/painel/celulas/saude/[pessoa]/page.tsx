import { Suspense } from "react";
import { notFound } from "next/navigation";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { exigirLogin } from "@/lib/auth";
import { supervisionaCelula } from "@/lib/celulas/acesso";
import { FormAvaliacao } from "@/modulos/celulas/form-crescimento";
import { Cabecalho } from "@/modulos/celulas/ui";

export const metadata = { title: "Saúde do líder em treinamento" };

export default function SaudePage({ params }: PageProps<"/painel/celulas/saude/[pessoa]">) {
  return (
    <>
      <Suspense fallback={<p className="text-slate-500">Carregando…</p>}>
        <Saude params={params} />
      </Suspense>
    </>
  );
}

async function Saude({ params }: { params: PageProps<"/painel/celulas/saude/[pessoa]">["params"] }) {
  const { pessoa } = await params;
  if (!/^[0-9a-f-]{36}$/.test(pessoa)) notFound();
  const u = await exigirLogin();
  const db = supabaseAdmin();
  const { data: cp } = await db.from("celula_participantes").select("celula_id, pessoas(nome)").eq("pessoa_id", pessoa).is("ate", null).maybeSingle();
  if (!cp || !(await supervisionaCelula(u, cp.celula_id))) notFound();
  const { data: det } = await db.rpc("saude_detalhe", { p_pessoa: pessoa });
  type L = { criterio_id: string; nome: string; tipo: string; valor: number | null; meta: number; pct: number | null; peso: number };
  const linhas = (det ?? []) as L[];
  const comDado = linhas.filter((l) => l.pct != null);
  const indice = comDado.length ? Math.round(comDado.reduce((a, l) => a + l.pct! * l.peso, 0) / comDado.reduce((a, l) => a + l.peso, 0)) : null;

  return (
    <>
      <Cabecalho titulo={(cp.pessoas as unknown as { nome: string }).nome} voltar="/painel/celulas/lideres" />
      <p className="text-3xl font-semibold">{indice ?? "–"}<span className="text-base font-normal text-slate-500"> / 100</span></p>
      <ul className="flex flex-col gap-1 text-sm">
        {linhas.map((l) => (
          <li key={l.criterio_id} className="flex justify-between rounded-lg border border-slate-200 bg-white p-2">
            <span>{l.nome} <span className="text-slate-400">(peso {l.peso})</span></span>
            <span>{l.valor == null ? "sem dado" : `${l.valor} de ${l.meta} · ${l.pct}%`}</span>
          </li>
        ))}
      </ul>
      <FormAvaliacao pessoaId={pessoa} criterios={linhas.filter((l) => l.tipo === "manual").map((l) => ({ id: l.criterio_id, nome: l.nome }))} />
    </>
  );
}
