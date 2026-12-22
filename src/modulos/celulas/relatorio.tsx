import { notFound, redirect } from "next/navigation";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { exigirLogin } from "@/lib/auth";
import { escopoNaCelula } from "@/lib/celulas/acesso";
import { brl } from "@/lib/format";
import { Cabecalho, agoraMs, quando } from "./ui";
import { FormRelatorio } from "./form-relatorio";

/** Relatório do encontro: preenche quem edita a célula, os demais só leem depois de enviado. */
export async function Relatorio({ encontro, ambiente }: { encontro: string; ambiente: "app" | "painel" }) {
  if (!/^[0-9a-f-]{36}$/.test(encontro)) notFound();
  const u = await exigirLogin();
  const base = ambiente === "painel" ? "/painel/celulas" : "/app/celula";

  const db = supabaseAdmin();
  const { data: e } = await db
    .from("encontros")
    .select("id, celula_id, inicio, status, total_presentes, total_visitantes, decisoes, oferta_centavos, observacoes, celulas(nome, fuso)")
    .eq("id", encontro)
    .maybeSingle();
  if (!e) notFound();
  const escopo = await escopoNaCelula(u, e.celula_id, ambiente);
  if (!escopo && ambiente === "app" && (await escopoNaCelula(u, e.celula_id, "painel"))) redirect(`/painel/celulas/relatorio/${e.id}`);
  if (!escopo) notFound();
  const celula = e.celulas as unknown as { nome: string; fuso: string };
  const titulo = `${celula.nome} · ${quando(e.inicio, celula.fuso)}`;

  if (e.status === "realizado") {
    const { data: pres } = await db
      .from("presencas_encontro")
      .select("presente, visitante, pessoas(nome)")
      .eq("encontro_id", e.id);
    type Pr = { presente: boolean; visitante: boolean; pessoas: { nome: string } };
    const lista = (pres ?? []) as unknown as Pr[];
    return (
      <>
        <Cabecalho titulo={titulo} voltar={`${base}/${e.celula_id}`} />
        <div className="rounded-xl border border-slate-200 bg-white p-4 text-sm">
          <p>
            {e.total_presentes} presentes · {e.total_visitantes} visitantes · {e.decisoes} decisões
            {e.oferta_centavos != null && ` · oferta ${brl(e.oferta_centavos)}`}
          </p>
          {e.observacoes && <p className="mt-2 text-slate-600">{e.observacoes}</p>}
          <ul className="mt-3 grid grid-cols-2 gap-1">
            {lista.map((p, i) => (
              <li key={i} className={p.presente ? "" : "text-slate-400 line-through"}>
                {p.pessoas.nome} {p.visitante && <span className="text-sky-700">(visitante)</span>}
              </li>
            ))}
          </ul>
        </div>
      </>
    );
  }
  if (e.status === "cancelado") {
    return (
      <>
        <Cabecalho titulo={titulo} voltar={`${base}/${e.celula_id}`} />
        <p className="text-slate-600">Encontro cancelado.</p>
      </>
    );
  }
  if (new Date(e.inicio).getTime() > agoraMs()) {
    return (
      <>
        <Cabecalho titulo={titulo} voltar={`${base}/${e.celula_id}`} />
        <p className="text-slate-600">O relatório abre depois que o encontro começar.</p>
      </>
    );
  }

  if (escopo === "leitura") {
    return (
      <>
        <Cabecalho titulo={titulo} voltar={`${base}/${e.celula_id}`} />
        <p className="text-slate-600">O relatório ainda não foi enviado.</p>
      </>
    );
  }

  const { data: part } = await db
    .from("celula_participantes")
    .select("funcao, pessoas(id, nome)")
    .eq("celula_id", e.celula_id)
    .is("ate", null);
  type Pa = { funcao: string; pessoas: { id: string; nome: string } };
  const pessoas = ((part ?? []) as unknown as Pa[])
    .map((p) => ({ id: p.pessoas.id, nome: p.pessoas.nome, frequentador: p.funcao === "frequentador" }))
    .sort((a, b) => a.nome.localeCompare(b.nome));

  return (
    <>
      <Cabecalho titulo={titulo} voltar={`${base}/${e.celula_id}`} />
      <FormRelatorio encontroId={e.id} pessoas={pessoas} ambiente={ambiente} />
    </>
  );
}
