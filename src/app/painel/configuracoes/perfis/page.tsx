import { Acao } from "@/components/acao";
import { Suspense } from "react";
import Link from "next/link";
import { Carregando, Tabela } from "@/components/ui";
import { organizacoesQueAdministra } from "@/lib/acessos";
import { exigirPermissao } from "@/lib/auth";
import { AREAS, igrejasCom } from "@/lib/permissoes";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const metadata = { title: "Perfis" };

export default function PerfisPage() {
  return <Suspense fallback={<Carregando />}><Perfis /></Suspense>;
}

async function Perfis() {
  const u = await exigirPermissao("config.acessos");
  const db = supabaseAdmin();
  const { data: igrejas } = await db.from("igrejas").select("organizacao_id").in("id", igrejasCom(u.permissoes, "config.acessos"));
  const orgs = [...new Set((igrejas ?? []).map((i) => i.organizacao_id))];
  const [{ data: perfis }, adm] = await Promise.all([
    db.from("perfis").select("id, organizacao_id, nome, descricao, acesso_total, permissoes, acessos(count)").in("organizacao_id", orgs).order("acesso_total", { ascending: false }).order("nome"),
    organizacoesQueAdministra(u.pessoaId),
  ]);
  return (
    <>
      <div className="flex flex-wrap justify-end">
        {adm.length > 0 && <Acao href="/painel/configuracoes/perfis/novo" icone="mais" rotulo="Novo perfil" />}
      </div>
      <Tabela colunas={["Perfil", "Áreas", "Pessoas"]}>
        {(perfis ?? []).map((p) => (
          <tr key={p.id}>
            <td>
              {adm.includes(p.organizacao_id) ? <Link href={`/painel/configuracoes/perfis/${p.id}`} className="font-medium hover:text-cor" data-dica={p.descricao || undefined}>{p.nome}</Link> : <span className="font-medium">{p.nome}</span>}
            </td>
            <td>{p.acesso_total ? "Tudo" : AREAS.filter((a) => p.permissoes.some((x: string) => x.startsWith(a.id + "."))).map((a) => a.nome).join(", ")}</td>
            <td>{(p.acessos as unknown as { count: number }[])[0]?.count ?? 0}</td>
          </tr>
        ))}
      </Tabela>
    </>
  );
}
