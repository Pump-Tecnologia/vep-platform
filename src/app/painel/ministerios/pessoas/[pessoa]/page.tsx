import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Acao } from "@/components/acao";
import { Cabecalho, Carregando, Cartao, Numero, Numeros, Situacao } from "@/components/ui";
import { diaBR, quando } from "@/modulos/ministerios/ui";
import { hojeBR } from "@/lib/datas";
import { linkWhats } from "@/lib/format";
import { lideraMinisterio, ministeriosDoPainel, statusRotulo, UUID } from "@/lib/ministerios/acesso";
import { integrantesDe } from "@/lib/ministerios/integrantes";
import { exigirArea } from "@/lib/painel";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { IntegranteForm } from "@/modulos/ministerios/integrante-form";
import { PapelDe } from "@/modulos/ministerios/papel";

export const metadata = { title: "Integrante" };

export default function IntegrantePage({ params }: PageProps<"/painel/ministerios/pessoas/[pessoa]">) {
  return <Suspense fallback={<Carregando />}><Ficha params={params} /></Suspense>;
}

/** Tudo que a pessoa faz nos ministérios que quem está vendo alcança. */
async function Ficha({ params }: { params: Promise<{ pessoa: string }> }) {
  const { pessoa } = await params;
  if (!UUID.test(pessoa)) notFound();
  const { u } = await exigirArea("ministerios");
  const lista = await ministeriosDoPainel(u);
  const ids = lista.map((m) => m.id);
  const meus = await integrantesDe(ids, { comSaidos: true, pessoaId: pessoa });
  if (!meus.length) notFound();
  const db = supabaseAdmin();
  const [edita, { data: funcoes }, { data: escalas }, { data: fora }] = await Promise.all([
    Promise.all(meus.map((g) => lideraMinisterio(u.pessoaId, g.ministerioId))),
    db.from("ministerio_funcoes").select("id, nome, ministerio_id").in("ministerio_id", meus.map((g) => g.ministerioId)).eq("ativa", true).order("ordem"),
    db.from("escalas").select("id, status, ministerio_funcoes(nome), compromissos!inner(id, titulo, inicio, ministerio_id, cancelado, escala_status)").eq("pessoa_id", pessoa)
      .in("compromissos.ministerio_id", ids).eq("compromissos.cancelado", false).eq("compromissos.escala_status", "publicada").order("compromissos(inicio)", { ascending: false }).limit(20),
    db.from("indisponibilidades").select("id, de, ate, motivo").eq("pessoa_id", pessoa).gte("ate", hojeBR()).order("de").limit(20),
  ]);
  const soma = (k: "noMes" | "em60" | "recusas") => meus.reduce((s, g) => s + g[k], 0);
  const p = meus[0];
  const nome = new Map(lista.map((m) => [m.id, m.nome]));
  return (
    <>
      <Cabecalho titulo={p.nome} voltar="/painel/ministerios/pessoas" arte="membros">
        {p.telefone && <Acao href={linkWhats(p.telefone)} externo icone="whatsapp" rotulo="Chamar no WhatsApp" tom="faixa" />}
      </Cabecalho>
      <Numeros>
        <Numero rotulo="escalas no mês" valor={soma("noMes")} />
        <Numero rotulo="nos últimos 60 dias" valor={soma("em60")} />
        <Numero rotulo="recusas em 60 dias" valor={soma("recusas")} alerta={soma("recusas") > 2} />
      </Numeros>
      <div className="central">
        <div>
          {meus.map((g, i) => (
            <Cartao key={g.ministerioId}>
              <h2 className="mb-4 flex items-center gap-2 text-xl"><Link href={`/painel/ministerios/${g.ministerioId}`} className="hover:text-cor">{nome.get(g.ministerioId)}</Link><PapelDe i={g} /></h2>
              {edita[i] ? <IntegranteForm i={g} funcoes={(funcoes ?? []).filter((f) => f.ministerio_id === g.ministerioId)} /> : <p>{g.funcoes.map((f) => f.nome).join(", ")}</p>}
            </Cartao>
          ))}
        </div>
        <aside>
          {!!fora?.length && (
            <section className="lado"><h2>Dias que não pode</h2><ul className="flex flex-col gap-2">{fora.map((f) => <li key={f.id}><span className="font-medium">{diaBR(f.de)}{f.ate !== f.de && ` a ${diaBR(f.ate)}`}</span>{f.motivo && <span className="block text-sm text-suave">{f.motivo}</span>}</li>)}</ul></section>
          )}
          <section className="lado">
            <h2>Escalas</h2>
            <ul className="flex flex-col gap-3">
              {(escalas ?? []).map((e) => {
                const c = e.compromissos as unknown as { id: string; titulo: string; inicio: string; ministerio_id: string };
                return (
                  <li key={e.id} className="flex items-start justify-between gap-3">
                    <Link href={`/painel/ministerios/${c.ministerio_id}/compromissos/${c.id}`} className="min-w-0 hover:text-cor"><span className="block font-medium">{c.titulo}</span><span className="block text-sm text-suave">{quando(c.inicio)}, {(e.ministerio_funcoes as unknown as { nome: string } | null)?.nome}</span></Link>
                    <Situacao s={e.status}>{statusRotulo[e.status]}</Situacao>
                  </li>
                );
              })}
            </ul>
          </section>
        </aside>
      </div>
    </>
  );
}
