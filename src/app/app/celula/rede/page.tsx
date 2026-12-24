import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Capa } from "@/components/app/capa";
import { nomeEVersao } from "@/components/app/celula";
import { Icone } from "@/components/icone";
import { Cabecalho, Carregando } from "@/components/ui";
import { exigirLogin } from "@/lib/auth";
import { estruturasDe } from "@/lib/celulas/acesso";
import { redeDaCelula } from "@/lib/celulas/minha";
import { corEvento } from "@/lib/evento-visual";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { DIAS_SEMANA } from "@/modulos/celulas/ui";

export const metadata = { title: "Rede" };

export default function RedePage() {
  return <Suspense fallback={<Carregando />}><Rede /></Suspense>;
}

/** Quem lidera rede ou supervisão: as células dela em ordem, e de qual cada uma nasceu. */
async function Rede() {
  const u = await exigirLogin();
  const estruturas = await estruturasDe(u.pessoaId);
  if (!estruturas.length) notFound();
  const { data } = await supabaseAdmin()
    .from("celulas")
    .select("id, nome, versao, estrutura_id, dia_semana, horario, mae:celula_mae_id(versao, nome), celula_participantes(funcao, pessoas(nome))")
    .in("estrutura_id", estruturas).eq("status", "ativa").is("celula_participantes.ate", null).order("versao").order("nome");
  type C = { id: string; nome: string; versao: number | null; estrutura_id: string; dia_semana: number; horario: string; mae: { versao: number | null; nome: string } | null; celula_participantes: { funcao: string; pessoas: { nome: string } }[] };
  const celulas = (data ?? []) as unknown as C[];
  const caminhos = new Map(await Promise.all([...new Set(celulas.map((c) => c.estrutura_id))].map(async (e) => [e, await redeDaCelula(e)] as const)));
  const redes = Map.groupBy(celulas, (c) => caminhos.get(c.estrutura_id)?.id ?? "");
  return (
    <>
      <Cabecalho titulo="Rede" voltar="/app/celula" />
      {[...redes].map(([id, lista]) => {
        const rede = caminhos.get(lista[0].estrutura_id);
        const gente = lista.reduce((s, c) => s + c.celula_participantes.length, 0);
        return (
          <section key={id} className="bloco-app">
            <Capa cor={rede?.cor} imagem={rede?.capa_url} topo={<div><h2>{rede?.nome.replace(/^rede\s+/i, "")}</h2></div>}>
              <div className="lado-a-lado"><strong className="text-[28px] font-semibold tracking-[-0.04em]">{lista.length} {lista.length === 1 ? "célula" : "células"}</strong><span className="text-lg font-semibold">{gente} pessoas</span></div>
            </Capa>
            {lista.map((c) => {
              const { nome, versao } = nomeEVersao(c);
              const lideres = c.celula_participantes.filter((p) => p.funcao === "lider").map((p) => p.pessoas.nome.split(" ")[0]).join(" e ");
              return (
                <Link key={c.id} href={`/painel/celulas/${c.id}`} className="toque" style={corEvento(rede?.cor)}>
                  <span className="versao versao-rede">{versao ?? <Icone nome="celulas" cheio />}</span>
                  <div><strong>{versao ? lideres || "Sem líder" : nome}</strong><small>{DIAS_SEMANA[c.dia_semana]}, {c.horario.slice(0, 5)}</small></div>
                  {c.mae && <span className="etiqueta"><Icone nome="ramo" />{c.mae.versao ? `${c.mae.versao}.0` : c.mae.nome}</span>}
                  <b className="quanto">{c.celula_participantes.length}</b>
                </Link>
              );
            })}
          </section>
        );
      })}
    </>
  );
}
