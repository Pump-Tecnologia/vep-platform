import { AcaoAbre } from "@/components/acao";
import { Suspense } from "react";
import { Carregando, Cartao, Vazio } from "@/components/ui";
import { estruturasDe } from "@/lib/celulas/acesso";
import { exigirArea, igrejasFiltradas } from "@/lib/painel";
import { etiquetaPessoa } from "@/lib/pessoas";
import { pode } from "@/lib/permissoes";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { FormRede } from "./form";

export const metadata = { title: "Redes" };

export default function RedesPage() {
  return <Suspense fallback={<Carregando />}><Redes /></Suspense>;
}

type No = {
  id: string; igreja_id: string; pai_id: string | null; nome: string; publico: string | null; cor: string | null; capa_url: string | null;
  responsavel: { nome: string; telefone: string | null } | null; celulas: { count: number }[];
};

async function Redes() {
  const { u } = await exigirArea("celulas");
  const db = supabaseAdmin();
  const [minhas, igrejas, editaveis] = await Promise.all([
    estruturasDe(u.pessoaId),
    igrejasFiltradas(u, ["celulas.ver", "celulas.editar"]),
    igrejasFiltradas(u, "celulas.editar"),
  ]);
  const filtros = [minhas.length && `id.in.(${minhas.join(",")})`, igrejas.length && `igreja_id.in.(${igrejas.join(",")})`].filter(Boolean);
  const [{ data }, { data: nomesIgrejas }] = await Promise.all([
    filtros.length
      ? db.from("estruturas").select("id, igreja_id, pai_id, nome, publico, cor, capa_url, responsavel:pessoas(nome, telefone), celulas(count)").eq("ativa", true).neq("celulas.status", "encerrada").or(filtros.join(",")).order("nome")
      : Promise.resolve({ data: [] }),
    db.from("igrejas").select("id, nome").in("id", editaveis).order("nome"),
  ]);
  const nos = (data ?? []) as unknown as No[];
  const ids = new Set(nos.map((n) => n.id));
  const raizes = nos.filter((n) => !n.pai_id || !ids.has(n.pai_id));

  const ramo = (n: No, nivel: number): React.ReactNode => (
    <li key={n.id} className={`relative ${nivel ? "pl-6" : ""}`}>
      <p className="flex items-center gap-2 pr-14 pt-2 font-medium">{n.cor && <span className="h-3 w-3 rounded-full" style={{ background: n.cor }} />}{n.nome}</p>
      <p className="pb-1 text-sm text-suave">{n.responsavel?.nome ?? "Sem responsável"} · {n.celulas[0]?.count ?? 0} células diretas</p>
      {pode(u.permissoes, n.igreja_id, "celulas.editar") && (
        <details className="text-sm">
          <AcaoAbre icone="editar" rotulo={`Editar ${n.nome}`} className="absolute right-0 top-2" />
          <FormRede
            rede={{ id: n.id, igrejaId: n.igreja_id, nome: n.nome, publico: n.publico, topo: !n.pai_id, cor: n.cor, capa_url: n.capa_url, responsavel: n.responsavel && etiquetaPessoa(n.responsavel) }}
          />
        </details>
      )}
      <ul>{nos.filter((f) => f.pai_id === n.id).map((f) => ramo(f, nivel + 1))}</ul>
    </li>
  );

  return (
    <>
      {editaveis.length > 0 && (
        <details className="abre">
            <AcaoAbre icone="mais" rotulo="Nova rede ou supervisão" />
            <FormRede igrejas={nomesIgrejas ?? []} pais={nos.filter((n) => !n.pai_id && editaveis.includes(n.igreja_id))} />
          </details>
      )}
      {raizes.length ? raizes.map((r) => <Cartao key={r.id}><ul>{ramo(r, 0)}</ul></Cartao>) : <Vazio>Nenhuma rede cadastrada.</Vazio>}
    </>
  );
}
