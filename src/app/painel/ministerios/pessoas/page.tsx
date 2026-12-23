import { Suspense } from "react";
import Link from "next/link";
import { Acao } from "@/components/acao";
import { Avatar } from "@/components/avatar";
import { Cabecalho, Carregando, Vazio } from "@/components/ui";
import { linkWhats } from "@/lib/format";
import { lideraMinisterio, ministeriosDoPainel } from "@/lib/ministerios/acesso";
import { integrantesDe, type Integrante } from "@/lib/ministerios/integrantes";
import { exigirArea, igrejasFiltradas } from "@/lib/painel";
import { PapelDe } from "@/modulos/ministerios/papel";
import { PorGente } from "@/modulos/ministerios/por-gente";
import { ABAS } from "../abas";

export const metadata = { title: "Líderes e integrantes" };

type Busca = Record<string, string | string[] | undefined>;

export default function PessoasPage({ searchParams }: PageProps<"/painel/ministerios/pessoas">) {
  return <Suspense fallback={<Carregando />}><Pessoas searchParams={searchParams} /></Suspense>;
}

const simples = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

async function Pessoas({ searchParams }: { searchParams: Promise<Busca> }) {
  const { u } = await exigirArea("ministerios");
  const sp = await searchParams;
  const um = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  const [q, ver, min] = [um("q").trim(), um("ver"), um("min")];
  const lista = await ministeriosDoPainel(u, await igrejasFiltradas(u, ["ministerios.ver", "ministerios.editar"]));
  const [gente, edita] = await Promise.all([
    integrantesDe(lista.map((m) => m.id)),
    Promise.all(lista.map((m) => lideraMinisterio(u.pessoaId, m.id))).then((l) => lista.filter((_, i) => l[i])),
  ]);
  const ministerio = new Map(lista.map((m) => [m.id, m]));

  // Uma linha por pessoa, com todos os ministérios dela
  const porPessoa = new Map<string, Integrante[]>();
  for (const g of gente) if (!min || g.ministerioId === min) porPessoa.set(g.pessoaId, [...(porPessoa.get(g.pessoaId) ?? []), g]);
  const pessoas = [...porPessoa.values()];
  const FILTROS: [string, string, (p: Integrante[]) => boolean][] = [
    ["", "Todos", () => true],
    ["lideranca", "Liderança", (p) => p.some((g) => g.papel !== "membro")],
    ["varios", "Em mais de um", (p) => gente.filter((g) => g.pessoaId === p[0].pessoaId).length > 1],
    ["cheios", "No limite do mês", (p) => p.some((g) => g.noMes >= ministerio.get(g.ministerioId)!.max_escalas_mes)],
    ["parados", "Sem servir há 60 dias", (p) => p.every((g) => g.status === "ativo" && !g.em60 && !g.noMes)],
    ["mudos", "Sem resposta", (p) => p.some((g) => g.pendentes > 0)],
  ];
  const filtro = FILTROS.find(([id]) => id === ver) ?? FILTROS[0];
  const vistos = pessoas.filter(filtro[2]).filter((p) => !q || simples(p[0].nome).includes(simples(q)) || (q.replace(/\D/g, "").length >= 4 && p[0].telefone?.includes(q.replace(/\D/g, ""))));
  const url = (muda: Record<string, string>) => {
    const s = new URLSearchParams(Object.entries({ q, ver, min, ...muda }).filter(([, v]) => v));
    return `/painel/ministerios/pessoas${s.size ? `?${s}` : ""}`;
  };
  return (
    <>
      <Cabecalho titulo="Ministérios" arte="ministerios" abas={ABAS} />
      <form className="flex flex-wrap gap-2" role="search">
        <input type="search" name="q" defaultValue={q} placeholder="Nome ou telefone" aria-label="Buscar" className="campo min-w-0 flex-1 basis-60" />
        {ver && <input type="hidden" name="ver" value={ver} />}
        <select name="min" defaultValue={min} aria-label="Ministério" className="campo"><option value="">Todos os ministérios</option>{lista.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}</select>
        <Acao icone="buscar" rotulo="Buscar" tom="suave" />
      </form>
      <nav className="pilulas" aria-label="Filtrar">
        {FILTROS.map(([id, nome, f]) => <Link key={id} href={url({ ver: id })} aria-current={id === filtro[0] ? "page" : undefined}>{nome}<small>{pessoas.filter(f).length}</small></Link>)}
      </nav>
      {edita.length > 0 && <PorGente ministerios={edita.map((m) => ({ id: m.id, nome: m.nome }))} />}
      {!vistos.length && <Vazio>Ninguém aqui.</Vazio>}
      <ul className="cartoes">
        {vistos.map((p) => (
          <li key={p[0].pessoaId} className="superficie flex items-start gap-3 rounded-3xl p-4">
            <Avatar nome={p[0].nome} grande />
            <Link href={`/painel/ministerios/pessoas/${p[0].pessoaId}`} className="min-w-0 flex-1 hover:text-cor">
              <span className="block truncate text-lg font-semibold">{p[0].nome}</span>
              {p.map((g) => (
                <span key={g.ministerioId} className="mt-1 flex items-center gap-2 text-sm text-suave">
                  <PapelDe i={g} />
                  <span className="min-w-0"><b className="font-semibold">{ministerio.get(g.ministerioId)!.nome}</b>{g.funcoes.length > 0 && `: ${g.funcoes.map((f) => f.nome).join(", ")}`}</span>
                </span>
              ))}
            </Link>
            {p[0].telefone && <Acao href={linkWhats(p[0].telefone)} externo icone="whatsapp" rotulo={`Chamar ${p[0].nome}`} tom="suave" />}
          </li>
        ))}
      </ul>
    </>
  );
}
