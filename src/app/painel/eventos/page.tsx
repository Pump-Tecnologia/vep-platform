import { Suspense } from "react";
import Link from "next/link";
import { Acao } from "@/components/acao";
import { Icone } from "@/components/icone";
import { Cabecalho, Carregando, Espaco, FaixaVazia, Situacao, Vazio } from "@/components/ui";
import { diaDe } from "@/lib/datas";
import { corEvento, iconeEvento } from "@/lib/evento-visual";
import { periodo } from "@/lib/format";
import { exigirArea, igrejasFiltradas } from "@/lib/painel";
import { igrejasCom, pode } from "@/lib/permissoes";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const metadata = { title: "Eventos" };

export default function EventosPage() {
  return <Espaco area="eventos"><Suspense fallback={<><FaixaVazia /><Carregando /></>}><Eventos /></Suspense></Espaco>;
}

async function Eventos() {
  const { u } = await exigirArea("eventos");
  const { data } = await supabaseAdmin()
    .from("eventos")
    .select("id, nome, inicio, fim, status, cor, icone, alcance, tem_inscricao, igreja_id, igrejas(nome), inscricoes(count)")
    .in("igreja_id", await igrejasFiltradas(u, ["eventos.ver", "eventos.editar", "eventos.vender", "eventos.checkin"]))
    .eq("inscricoes.status", "confirmada")
    .order("inicio");
  const eventos = data ?? [];
  const agora = new Date().getTime();
  const passou = (e: (typeof eventos)[number]) => Date.parse(e.fim) < agora || e.status === "cancelado";
  const vindo = eventos.filter((e) => !passou(e));
  const passados = eventos.filter(passou).reverse();
  const confirmados = (e: (typeof eventos)[number]) => (e.inscricoes as unknown as { count: number }[])[0]?.count ?? 0;
  return (
    <>
      <Cabecalho titulo="Eventos" arte="eventos">
        {igrejasCom(u.permissoes, "eventos.editar").length > 0 && <Acao href="/painel/eventos/novo" icone="mais" rotulo="Novo evento" tom="faixa" />}
      </Cabecalho>
      {!eventos.length && <Vazio>Nenhum evento por aqui.</Vazio>}
      <div className="mosaico mosaico-eventos">
        {vindo.map((e) => {
          const dias = Math.ceil((Date.parse(e.inicio) - agora) / 864e5);
          return (
            <Link key={e.id} href={`/painel/eventos/${e.id}`} data-espaco="evento" style={corEvento(e.cor)}>
              <Icone nome={iconeEvento(e.icone)} cheio />
              <strong>{e.nome}</strong>
              <span>{periodo(diaDe(e.inicio), diaDe(e.fim))}</span>
              <span>{[
                e.status === "publicado" ? (dias > 0 ? `faltam ${dias} dias` : "acontecendo") : e.status,
                e.tem_inscricao && confirmados(e) > 0 && `${confirmados(e)} confirmados`,
                e.alcance === "organizacao" ? "todas as igrejas" : (e.igrejas as unknown as { nome: string }).nome,
              ].filter(Boolean).join(", ")}</span>
            </Link>
          );
        })}
      </div>
      {passados.length > 0 && (
        <section>
          <h2 className="mb-2 text-xl">Já aconteceram</h2>
          <ul className="linhas">
            {passados.map((e) => (
              <li key={e.id} data-espaco="evento" style={corEvento(e.cor)}>
                <span className="ladrilho"><Icone nome={iconeEvento(e.icone)} cheio /></span>
                <Link href={`/painel/eventos/${e.id}`} className="min-w-0 flex-1 hover:text-cor"><span className="block font-semibold">{e.nome}</span><span className="block text-sm text-suave">{periodo(diaDe(e.inicio), diaDe(e.fim))}{confirmados(e) > 0 && `, ${confirmados(e)} pessoas`}</span></Link>
                {e.status === "cancelado" && <Situacao s="cancelado" />}
                {pode(u.permissoes, e.igreja_id, "eventos.editar") && <Acao href={`/painel/eventos/novo?de=${e.id}`} icone="repetir" rotulo={`Repetir ${e.nome}`} tom="suave" />}
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
