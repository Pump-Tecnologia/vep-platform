import { Suspense } from "react";
import { Cabecalho, Carregando, Numero, Tabela, Vazio } from "@/components/ui";
import { filtroCelulas } from "@/lib/celulas/acesso";
import { exigirArea, igrejasFiltradas } from "@/lib/painel";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { agoraMs, quando } from "@/modulos/celulas/ui";

export const metadata = { title: "Consolidação" };

export default function ConsolidacaoPage() {
  return <Suspense fallback={<Carregando />}><Lista /></Suspense>;
}

type Linha = {
  id: string; motivo: string; prazo: string; ultimo_contato: string | null;
  pessoa: { nome: string }; responsavel: { nome: string } | null; celulas: { nome: string };
};

/** Visão da gestão: quem está sendo acompanhado, por quem e o que atrasou. O contato em si é feito no app. */
async function Lista() {
  const { u } = await exigirArea("celulas");
  const filtro = await filtroCelulas(u, await igrejasFiltradas(u, ["celulas.ver", "celulas.editar"]));
  const { data } = filtro
    ? await supabaseAdmin()
        .from("acompanhamentos")
        .select("id, motivo, prazo, ultimo_contato, pessoa:pessoas!acompanhamentos_pessoa_id_fkey(nome), responsavel:pessoas!acompanhamentos_responsavel_id_fkey(nome), celulas!inner(nome)")
        .in("status", ["aberto", "em_andamento"])
        .or(filtro, { referencedTable: "celulas" })
        .order("prazo")
        .limit(500)
    : { data: [] };
  const lista = (data ?? []) as unknown as Linha[];
  const atrasado = (a: Linha) => !a.ultimo_contato && new Date(a.prazo).getTime() < agoraMs();
  const atrasados = lista.filter(atrasado).length;
  return (
    <>
      <Cabecalho titulo="Consolidação" />
      <section className="grid grid-cols-2 gap-3 sm:max-w-sm">
        <Numero rotulo="Em acompanhamento" valor={lista.length} />
        <Numero rotulo="Sem contato no prazo" valor={atrasados} alerta={atrasados > 0} />
      </section>
      {lista.length ? (
        <Tabela colunas={["Pessoa", "Motivo", "Célula", "Responsável", "Contato"]}>
          {lista.map((a) => (
            <tr key={a.id}>
              <td className="font-medium">{a.pessoa.nome}</td>
              <td>{a.motivo}</td>
              <td>{a.celulas.nome}</td>
              <td>{a.responsavel?.nome ?? "Sem responsável"}</td>
              <td className={atrasado(a) ? "font-medium text-red-700" : ""}>
                {a.ultimo_contato ? `Último: ${quando(a.ultimo_contato)}` : `${atrasado(a) ? "Atrasado desde" : "Até"} ${quando(a.prazo)}`}
              </td>
            </tr>
          ))}
        </Tabela>
      ) : <Vazio>Ninguém em acompanhamento agora.</Vazio>}
    </>
  );
}
