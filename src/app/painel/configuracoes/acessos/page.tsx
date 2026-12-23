import { Suspense } from "react";
import { Carregando, Cartao, Tabela, Vazio } from "@/components/ui";
import { organizacoesQueAdministra, podeConceder, type Perfil } from "@/lib/acessos";
import { exigirPermissao } from "@/lib/auth";
import { igrejasFiltradas } from "@/lib/painel";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { CriarLogin, FormAcesso, Revogar } from "../forms";

export const metadata = { title: "Acessos" };

export default function AcessosPage() {
  return <Suspense fallback={<Carregando />}><Acessos /></Suspense>;
}

type Linha = {
  id: string; igreja_id: string | null; perfis: Perfil; igrejas: { nome: string } | null;
  pessoa: { id: string; nome: string; email: string | null; auth_user_id: string | null };
};
type Nome = { nome: string } | null;
type ComLogin = Linha["pessoa"];

async function Acessos() {
  const u = await exigirPermissao("config.acessos");
  const db = supabaseAdmin();
  const ids = await igrejasFiltradas(u, "config.acessos");
  const { data: igrejas } = await db.from("igrejas").select("id, nome, organizacao_id").in("id", ids).order("sede_id", { nullsFirst: true }).order("nome");
  const orgs = [...new Set((igrejas ?? []).map((i) => i.organizacao_id))];
  const [{ data }, { data: todosPerfis }, { data: redes }, { data: ministerios }, adm] = await Promise.all([
    db.from("acessos").select("id, igreja_id, perfis!inner(*), igrejas(nome), pessoa:pessoas!acessos_pessoa_id_fkey(id, nome, email, auth_user_id)").in("perfis.organizacao_id", orgs).or(`igreja_id.is.null,igreja_id.in.(${ids.join(",")})`),
    db.from("perfis").select("*").in("organizacao_id", orgs).order("nome"),
    db.from("estruturas").select("id, nome, responsavel:pessoas(id, nome, email, auth_user_id)").in("igreja_id", ids).eq("ativa", true).not("responsavel_id", "is", null).order("nome"),
    db.from("ministerio_membros").select("funcao, pessoas(id, nome, email, auth_user_id), ministerios!inner(nome, igreja_id)").in("ministerios.igreja_id", ids).eq("status", "ativo").in("funcao", ["lider", "auxiliar"]),
    organizacoesQueAdministra(u.pessoaId),
  ]);
  const perfis = (todosPerfis ?? []) as Perfil[];
  // Só oferece o que a pessoa conseguiria mesmo conceder
  const concediveis = (await Promise.all(perfis.map(async (p) => ((await Promise.all(ids.map((i) => podeConceder(u, p, i)))).some(Boolean) ? p : null)))).filter((p) => p !== null);
  const linhas = ((data ?? []) as unknown as Linha[]).sort((a, b) => a.pessoa.nome.localeCompare(b.pessoa.nome));
  const gerencia = new Map(await Promise.all(linhas.map(async (l) => [l.id, await podeConceder(u, l.perfis, l.igreja_id)] as const)));

  const automaticos = [
    ...(redes ?? []).map((r) => ({ id: r.id, pessoa: r.responsavel as unknown as ComLogin, cuida: r.nome })),
    ...(ministerios ?? []).map((m) => {
      const pessoa = m.pessoas as unknown as ComLogin;
      const nome = (m.ministerios as unknown as Nome)?.nome;
      return { id: `${nome}:${pessoa.id}`, pessoa, cuida: `${nome} (${m.funcao === "lider" ? "líder" : "auxiliar"})` };
    }),
  ];

  return (
    <div className="flex flex-col gap-6">
      <Cartao>
        <h2 className="mb-2 font-medium">Dar acesso ao painel</h2>
        <FormAcesso perfis={concediveis.map(({ id, nome }) => ({ id, nome }))} igrejas={(igrejas ?? []).map(({ id, nome }) => ({ id, nome }))} todas={adm.length > 0} />
        <p className="mt-2 text-xs text-slate-500">A pessoa precisa estar cadastrada em Pessoas.</p>
      </Cartao>
      {linhas.length ? (
        <Tabela colunas={["Pessoa", "Perfil", "Onde", "Login", ""]}>
          {linhas.map((l) => (
            <tr key={l.id}>
              <td className="font-medium">{l.pessoa.nome}</td>
              <td>{l.perfis.nome}</td>
              <td>{l.igrejas?.nome ?? "Todas as igrejas"}</td>
              <td>{l.pessoa.auth_user_id ? "ok" : gerencia.get(l.id) ? <CriarLogin pessoaId={l.pessoa.id} email={l.pessoa.email} /> : "sem login"}</td>
              <td>{gerencia.get(l.id) && <Revogar id={l.id} />}</td>
            </tr>
          ))}
        </Tabela>
      ) : <Vazio>Ninguém com acesso ainda.</Vazio>}
      <section className="flex flex-col gap-2">
        <h2 className="font-medium">Acesso automático</h2>
        <p className="text-sm text-slate-600">
          Quem cuida de rede ou ministério entra no painel sozinho e só vê o que é dele. Pra mudar, troque o responsável em Células, Redes, ou a função em Ministérios, Membros.
        </p>
        {automaticos.length ? (
          <Tabela colunas={["Pessoa", "Cuida de", "Login"]}>
            {automaticos.map((a) => (
              <tr key={a.id}>
                <td>{a.pessoa.nome}</td>
                <td>{a.cuida}</td>
                <td>{a.pessoa.auth_user_id ? "ok" : <CriarLogin pessoaId={a.pessoa.id} email={a.pessoa.email} />}</td>
              </tr>
            ))}
          </Tabela>
        ) : <Vazio>Nenhuma rede ou ministério com responsável.</Vazio>}
      </section>
    </div>
  );
}
