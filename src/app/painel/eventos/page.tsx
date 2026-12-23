import { Acao } from "@/components/acao";
import { Suspense } from "react";
import Link from "next/link";
import { Cabecalho, Carregando, Espaco, FaixaVazia, Situacao, Tabela, Vazio } from "@/components/ui";
import { exigirArea, igrejasFiltradas } from "@/lib/painel";
import { igrejasCom } from "@/lib/permissoes";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { dataBR } from "@/lib/format";

export const metadata = { title: "Eventos" };

export default function EventosPage() {
  return <Espaco area="eventos"><Suspense fallback={<><FaixaVazia /><Carregando /></>}><Eventos /></Suspense></Espaco>;
}

async function Eventos() {
  const { u } = await exigirArea("eventos");
  const { data: eventos } = await supabaseAdmin()
    .from("eventos")
    .select("id, nome, inicio, status, igrejas(nome)")
    .in("igreja_id", await igrejasFiltradas(u, ["eventos.ver", "eventos.editar", "eventos.vender", "eventos.checkin"]))
    .order("inicio", { ascending: false });
  return (
    <>
      <Cabecalho titulo="Eventos" arte="eventos">
        {igrejasCom(u.permissoes, "eventos.editar").length > 0 && <Acao href="/painel/eventos/novo" icone="mais" rotulo="Novo evento" />}
      </Cabecalho>
      {eventos?.length ? (
        <Tabela colunas={["Evento", "Data", "Igreja", "Situação"]}>
          {eventos.map((e) => (
            <tr key={e.id}>
              <td><Link href={`/painel/eventos/${e.id}`} className="font-medium hover:text-cor">{e.nome}</Link></td>
              <td>{dataBR(e.inicio)}</td>
              <td>{(e.igrejas as unknown as { nome: string })?.nome}</td>
              <td><Situacao s={e.status} /></td>
            </tr>
          ))}
        </Tabela>
      ) : <Vazio>Nenhum evento por aqui.</Vazio>}
    </>
  );
}
