import { Acao } from "@/components/acao";
import { Suspense } from "react";
import Link from "next/link";
import { Carregando, Numero, Numeros, Tabela, Vazio } from "@/components/ui";
import { estruturasGeridas, filtroCelulas } from "@/lib/celulas/acesso";
import { exigirArea, igrejasFiltradas } from "@/lib/painel";
import { decimal } from "@/lib/format";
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
      <div className="flex flex-wrap items-start justify-between gap-4">
      <Numeros>
        <Numero rotulo="Células ativas" valor={ind?.length ?? 0} />
        <Numero rotulo="Membros" valor={soma("membros")} />
        <Numero rotulo="Visitantes (8 sem.)" valor={soma("visitantes_8s")} />
        <Numero rotulo="Decisões (8 sem.)" valor={soma("decisoes_8s")} />
        <Numero rotulo="Relatórios atrasados" valor={soma("relatorios_atrasados")} alerta={soma("relatorios_atrasados") > 0} />
      </Numeros>
      {geridas.length > 0 && <Acao href="/painel/celulas/nova" icone="mais" rotulo="Nova célula" />}
      </div>
      {ind?.length ? (
        <Tabela colunas={["Célula", "Rede", "Membros", "Média", "Visitantes", "Atrasados"]}>
          {ind.map((i) => (
            <tr key={i.celula_id}>
              <td><Link className="font-medium hover:text-cor" href={`/painel/celulas/${i.celula_id}`}>{i.nome}</Link></td>
              <td>{rede.get(i.estrutura_id) ?? "Sem rede"}</td>
              <td>{i.membros}</td>
              <td>{decimal(i.media_presentes)}</td>
              <td>{i.visitantes_8s ?? 0}</td>
              <td className={i.relatorios_atrasados ? "font-medium text-erro" : ""}>{i.relatorios_atrasados}</td>
            </tr>
          ))}
        </Tabela>
      ) : <Vazio>Nenhuma célula por aqui.</Vazio>}
    </>
  );
}
