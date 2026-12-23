import { Suspense } from "react";
import Link from "next/link";
import { Acao } from "@/components/acao";
import { Avatar } from "@/components/avatar";
import { Carregando } from "@/components/ui";
import { daquiADias, hojeBR } from "@/lib/datas";
import { linkWhats } from "@/lib/format";
import { ministerioDoPainel } from "@/lib/ministerios/acesso";
import { integrantesDe } from "@/lib/ministerios/integrantes";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { PapelDe } from "@/modulos/ministerios/papel";
import { quando } from "@/modulos/ministerios/ui";
import { tarefasDe } from "@/modulos/tarefas/dados";
import { ListaTarefas } from "@/modulos/tarefas/lista";

export default function CentralPage({ params }: PageProps<"/painel/ministerios/[id]">) {
  return <Suspense fallback={<Carregando />}><Central params={params} /></Suspense>;
}

async function Central({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { m, edita } = await ministerioDoPainel(id);
  const base = `/painel/ministerios/${id}`;
  const [gente, tarefas, { data: compromissos }] = await Promise.all([
    integrantesDe([id]),
    tarefasDe("ministerio_id", id),
    supabaseAdmin().from("compromissos").select("id, titulo, inicio, tipo, escala_status, repertorio_status, escalas(status, pessoas(nome))").eq("ministerio_id", id).eq("cancelado", false)
      .gte("inicio", daquiADias(0)).lte("inicio", daquiADias(30)).order("inicio").limit(6),
  ]);
  const ativos = gente.filter((g) => g.status === "ativo");
  const lideranca = gente.filter((g) => g.papel !== "membro");
  const pessoas = `/painel/ministerios/pessoas?min=${id}`;
  const parados = ativos.filter((g) => !g.em60 && !g.noMes).length;
  const cheios = ativos.filter((g) => g.noMes >= m.max_escalas_mes).length;
  const mudos = gente.filter((g) => g.pendentes > 0).length;
  return (
    <div className="central">
      <div>
        <section className="resumo" aria-label="Resumo">
          <Link href={`${base}/membros`} className="bloco-numero cheio"><strong>{ativos.length}</strong><span>servindo</span></Link>
          <Link href={`${pessoas}&ver=mudos`} className="bloco-numero"><strong>{mudos}</strong><span>sem responder</span></Link>
          <Link href={`${pessoas}&ver=cheios`} className="bloco-numero"><strong>{cheios}</strong><span>no limite do mês</span></Link>
          <Link href={`${pessoas}&ver=parados`} className="bloco-numero"><strong>{parados}</strong><span>sem servir há 60 dias</span></Link>
        </section>
        <section>
          <div className="mb-3 flex items-center justify-between"><h2 className="text-xl">Próximos</h2><Acao href={`${base}/agenda`} icone="ir" rotulo="Agenda completa" tom="suave" /></div>
          <ul className="flex flex-col gap-2">
            {(compromissos ?? []).map((c) => {
              const lista = c.escalas as unknown as { status: string; pessoas: { nome: string } }[];
              const validos = lista.filter((e) => e.status !== "recusado");
              const certos = validos.filter((e) => e.status === "confirmado").length;
              const faltam = validos.filter((e) => e.status === "pendente").map((e) => e.pessoas.nome.split(" ")[0]);
              return (
                <li key={c.id}>
                  <Link href={`${base}/compromissos/${c.id}`} className="superficie flex items-center gap-4 rounded-3xl px-5 py-4 hover:bg-cor-leve">
                    <span className="min-w-0 flex-1">
                      <span className="block text-lg font-semibold">{c.titulo}</span>
                      <span className="block truncate text-sm text-suave">{quando(c.inicio)}{c.escala_status === "publicada" && faltam.length > 0 && `, falta ${faltam.slice(0, 4).join(", ")}${faltam.length > 4 ? ` e mais ${faltam.length - 4}` : ""}`}</span>
                      {c.tipo !== "ensaio" && c.escala_status === "publicada" && validos.length > 0 && <span className="medidor mt-2 max-w-72"><i style={{ width: `${(certos / validos.length) * 100}%` }} /></span>}
                    </span>
                    {c.tipo !== "ensaio" && (c.escala_status === "publicada" ? <strong className="text-2xl text-cor">{certos}/{validos.length}</strong> : <b className="text-atencao">sem escala</b>)}
                  </Link>
                </li>
              );
            })}
          </ul>
          {!compromissos?.length && <p className="text-suave">Nada nos próximos 30 dias.</p>}
        </section>
      </div>
      <aside>
        <section className="lado">
          <h2>Liderança</h2>
          <ul className="linhas">
            {lideranca.map((l) => (
              <li key={l.pessoaId}>
                <Avatar nome={l.nome} />
                <Link href={`/painel/ministerios/pessoas/${l.pessoaId}`} className="min-w-0 flex-1 truncate font-semibold hover:text-cor">{l.nome}</Link>
                <PapelDe i={l} />
                {l.telefone && <Acao href={linkWhats(l.telefone)} externo icone="whatsapp" rotulo={`Chamar ${l.nome}`} tom="suave" />}
              </li>
            ))}
          </ul>
          {!lideranca.length && <p className="font-medium text-erro">Sem líder</p>}
        </section>
        <ListaTarefas tarefas={tarefas} alvo={{ ministerio_id: id }} hoje={hojeBR()} edita={edita} />
      </aside>
    </div>
  );
}
