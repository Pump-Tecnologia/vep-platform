import { Acao } from "@/components/acao";
import { Suspense } from "react";
import Link from "next/link";
import { lerBusca, Paginacao } from "@/components/paginacao";
import { Cabecalho, Carregando, Tabela, Vazio, campo } from "@/components/ui";
import { exigirArea, igrejasFiltradas } from "@/lib/painel";
import { igrejasCom } from "@/lib/permissoes";
import { termoSeguro } from "@/lib/pessoas";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const metadata = { title: "Pessoas" };
const POR_PAGINA = 50;

export default function PessoasPage({ searchParams }: PageProps<"/painel/pessoas">) {
  return <Suspense fallback={<Carregando />}><Pessoas searchParams={searchParams} /></Suspense>;
}

async function Pessoas({ searchParams }: Pick<PageProps<"/painel/pessoas">, "searchParams">) {
  const { u } = await exigirArea("pessoas");
  const { filtros, pagina } = lerBusca(await searchParams, ["q", "vinculo"]);
  const igrejas = await igrejasFiltradas(u, ["pessoas.ver", "pessoas.editar"]);
  let consulta = supabaseAdmin()
    .from("pessoas")
    .select("id, nome, telefone, email, vinculos!inner(status, igrejas(nome))", { count: "exact" })
    .in("vinculos.igreja_id", igrejas);
  if (["visitante", "frequentador", "membro"].includes(filtros.vinculo)) consulta = consulta.eq("vinculos.status", filtros.vinculo);
  const termo = termoSeguro(filtros.q);
  const digitos = filtros.q.replace(/\D/g, "");
  if (termo) {
    const partes = [`nome.ilike.*${termo}*`, `email.ilike.*${termo}*`];
    if (digitos.length >= 4) partes.push(`telefone.like.*${digitos}*`);
    if (digitos.length === 11) partes.push(`cpf.eq.${digitos}`);
    consulta = consulta.or(partes.join(","));
  }
  const { data, count } = await consulta.order("nome").order("id").range((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA - 1);
  return (
    <>
      <Cabecalho titulo="Pessoas" arte="pessoas">
        {igrejasCom(u.permissoes, "pessoas.editar").length > 0 && <Acao href="/painel/pessoas/nova" icone="mais" rotulo="Nova pessoa" />}
      </Cabecalho>
      <form className="flex flex-wrap gap-2">
        <input name="q" type="search" defaultValue={filtros.q} placeholder="Nome, telefone, e-mail ou CPF" className={`${campo} min-w-0 flex-1`} aria-label="Buscar" />
        <select name="vinculo" defaultValue={filtros.vinculo} className={campo} aria-label="Vínculo">
          <option value="">Todos</option><option value="membro">Membros</option><option value="frequentador">Frequentadores</option><option value="visitante">Visitantes</option>
        </select>
        <Acao icone="buscar" rotulo="Buscar" tom="suave" />
      </form>
      <p className="text-sm text-suave">{count ?? 0} {count === 1 ? "pessoa" : "pessoas"}</p>
      {data?.length ? (
        <Tabela colunas={["Nome", "Telefone", "E-mail", "Vínculo"]}>
          {data.map((p) => (
            <tr key={p.id}>
              <td><Link href={`/painel/pessoas/${p.id}`} className="font-medium hover:text-cor">{p.nome}</Link></td>
              <td>{p.telefone}</td>
              <td>{p.email}</td>
              <td>{p.vinculos.map((v) => `${v.status} (${(v.igrejas as unknown as { nome: string }).nome})`).join(", ")}</td>
            </tr>
          ))}
        </Tabela>
      ) : <Vazio>Ninguém encontrado.</Vazio>}
      <Paginacao base="/painel/pessoas" filtros={filtros} pagina={pagina} porPagina={POR_PAGINA} total={count ?? 0} />
    </>
  );
}
