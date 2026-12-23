import { Suspense } from "react";
import Link from "next/link";
import { Acao } from "@/components/acao";
import { Avatar } from "@/components/avatar";
import { Carregando } from "@/components/ui";
import { linkWhats } from "@/lib/format";
import { ministerioDoPainel } from "@/lib/ministerios/acesso";
import { integrantesDe } from "@/lib/ministerios/integrantes";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { IntegranteForm } from "@/modulos/ministerios/integrante-form";
import { PapelDe } from "@/modulos/ministerios/papel";
import { PorGente } from "@/modulos/ministerios/por-gente";

export const metadata = { title: "Líderes e integrantes" };

export default function MembrosPage({ params, searchParams }: PageProps<"/painel/ministerios/[id]/membros">) {
  return <Suspense fallback={<Carregando />}><Membros params={params} searchParams={searchParams} /></Suspense>;
}

async function Membros({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { id } = await params;
  const { m, edita } = await ministerioDoPainel(id);
  const { funcao } = await searchParams;
  const [gente, { data: funcoes }] = await Promise.all([
    integrantesDe([id], { comSaidos: edita }),
    supabaseAdmin().from("ministerio_funcoes").select("id, nome").eq("ministerio_id", id).eq("ativa", true).order("ordem"),
  ]);
  const base = `/painel/ministerios/${id}/membros`;
  const vistos = gente.filter((g) => !funcao || g.funcoes.some((f) => f.id === funcao));
  const conta = (f: string) => gente.filter((g) => g.status !== "saiu" && g.funcoes.some((x) => x.id === f)).length;
  return (
    <>
      {!!funcoes?.length && (
        <nav className="pilulas" aria-label="Filtrar por função">
          <Link href={base} aria-current={!funcao ? "page" : undefined}>Todos<small>{gente.filter((g) => g.status !== "saiu").length}</small></Link>
          {funcoes.map((f) => <Link key={f.id} href={`${base}?funcao=${f.id}`} aria-current={funcao === f.id ? "page" : undefined}>{f.nome}<small>{conta(f.id)}</small></Link>)}
        </nav>
      )}
      {edita && <PorGente ministerios={[{ id, nome: m.nome }]} />}
      <ul className="flex flex-col gap-2">
        {vistos.map((g) => (
          <li key={g.pessoaId} className="superficie rounded-3xl p-4">
            <details name="integrante">
              <summary className={`flex items-center gap-3 ${edita ? "cursor-pointer" : ""} ${g.status === "saiu" ? "opacity-60" : ""}`}>
                <Avatar nome={g.nome} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{g.nome}</span>
                  <span className="block truncate text-sm text-suave">{[g.funcoes.map((f) => f.nome).join(", ") || "sem função", `${g.noMes}/${m.max_escalas_mes} no mês`, g.pendentes && `${g.pendentes} sem resposta`].filter(Boolean).join(" · ")}</span>
                </span>
                <PapelDe i={g} />
              </summary>
              <div className="mt-4 flex flex-col gap-4">
                {edita && <IntegranteForm i={g} funcoes={funcoes ?? []} />}
                <div className="flex gap-2">
                  <Acao href={`/painel/ministerios/pessoas/${g.pessoaId}`} icone="ir" rotulo="Ficha completa" tom="suave" />
                  {g.telefone && <Acao href={linkWhats(g.telefone)} externo icone="whatsapp" rotulo="Chamar no WhatsApp" tom="suave" />}
                </div>
              </div>
            </details>
          </li>
        ))}
      </ul>
    </>
  );
}
