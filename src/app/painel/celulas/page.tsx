import { Suspense } from "react";
import Link from "next/link";
import { Cabecalho, Carregando, Numero, Tabela, Vazio, botao } from "@/components/ui";
import { estruturasGeridas, filtroCelulas } from "@/lib/celulas/acesso";
import { exigirArea, igrejasFiltradas } from "@/lib/painel";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const metadata = { title: "Células" };

export default function CelulasPage() {
  return <Suspense fallback={<Carregando />}><Indicadores /></Suspense>;
}

async function Indicadores() {
  const { u } = await exigirArea("celulas");
  const db = supabaseAdmin();
  const filtro = await filtroCelulas(u, await igrejasFiltradas(u, ["celulas.ver", "celulas.editar"]));
  const [{ data: ind }, { data: estruturas }, geridas] = await Promise.all([
    filtro ? db.from("celulas_indicadores").select("*").or(filtro).order("relatorios_atrasados", { ascending: false }).order("nome") : Promise.resolve({ data: [] }),
    db.from("estruturas").select("id, nome"),
    estruturasGeridas(u),
  ]);
  const rede = new Map((estruturas ?? []).map((e) => [e.id, e.nome]));
  const soma = (campo: "membros" | "visitantes_8s" | "decisoes_8s" | "relatorios_atrasados") => (ind ?? []).reduce((a, i) => a + (i[campo] ?? 0), 0);
  return (
    <>
      <Cabecalho titulo="Células">
        {geridas.length > 0 && <Link href="/painel/celulas/nova" className={botao}>Nova célula</Link>}
      </Cabecalho>
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <Numero rotulo="Células ativas" valor={ind?.length ?? 0} />
        <Numero rotulo="Membros" valor={soma("membros")} />
        <Numero rotulo="Visitantes (8 sem.)" valor={soma("visitantes_8s")} />
        <Numero rotulo="Decisões (8 sem.)" valor={soma("decisoes_8s")} />
        <Numero rotulo="Relatórios atrasados" valor={soma("relatorios_atrasados")} alerta={soma("relatorios_atrasados") > 0} />
      </section>
      {ind?.length ? (
        <Tabela colunas={["Célula", "Rede", "Membros", "Média", "Visitantes", "Atrasados"]}>
          {ind.map((i) => (
            <tr key={i.celula_id}>
              <td><Link className="font-medium underline-offset-2 hover:underline" href={`/painel/celulas/${i.celula_id}`}>{i.nome}</Link></td>
              <td>{rede.get(i.estrutura_id) ?? "Sem rede"}</td>
              <td>{i.membros}</td>
              <td>{i.media_presentes ?? "–"}</td>
              <td>{i.visitantes_8s ?? 0}</td>
              <td className={i.relatorios_atrasados ? "font-medium text-red-700" : ""}>{i.relatorios_atrasados}</td>
            </tr>
          ))}
        </Tabela>
      ) : <Vazio>Nenhuma célula por aqui.</Vazio>}
    </>
  );
}
