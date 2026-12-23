import { Suspense } from "react";
import Link from "next/link";
import { Avatares } from "@/components/avatar";
import { Icone } from "@/components/icone";
import { Cabecalho, Carregando, Vazio } from "@/components/ui";
import { daquiADias } from "@/lib/datas";
import { ministeriosDoPainel } from "@/lib/ministerios/acesso";
import { integrantesDe } from "@/lib/ministerios/integrantes";
import { exigirArea, igrejasFiltradas } from "@/lib/painel";
import { igrejasCom } from "@/lib/permissoes";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { NovoMinisterio } from "@/modulos/ministerios/por-gente";
import { quando } from "@/modulos/ministerios/ui";
import { ABAS } from "./abas";

export const metadata = { title: "Ministérios" };

export default function MinisteriosPage() {
  return <Suspense fallback={<Carregando />}><Lista /></Suspense>;
}

async function Lista() {
  const { u } = await exigirArea("ministerios");
  const db = supabaseAdmin();
  const cria = igrejasCom(u.permissoes, "ministerios.editar");
  const lista = await ministeriosDoPainel(u, await igrejasFiltradas(u, ["ministerios.ver", "ministerios.editar"]));
  const ids = lista.map((m) => m.id);
  const [gente, { data: compromissos }, { data: igrejas }] = await Promise.all([
    integrantesDe(ids),
    db.from("compromissos").select("ministerio_id, titulo, inicio, escala_status, escalas(status)").in("ministerio_id", ids).eq("cancelado", false).neq("tipo", "ensaio").gte("inicio", daquiADias(0)).lte("inicio", daquiADias(30)).order("inicio"),
    cria.length ? db.from("igrejas").select("id, nome").in("id", cria).order("nome") : { data: [] },
  ]);
  const varias = new Set(lista.map((m) => m.igreja)).size > 1;
  return (
    <>
      <Cabecalho titulo="Ministérios" arte="ministerios" abas={ABAS} />
      {!!igrejas?.length && <NovoMinisterio igrejas={igrejas} />}
      {!lista.length && <Vazio>Nenhum ministério por aqui.</Vazio>}
      <ul className="cartoes">
        {lista.map((m) => {
          const meus = gente.filter((g) => g.ministerioId === m.id);
          const lideres = meus.filter((g) => g.papel !== "membro" && g.status === "ativo");
          const prox = (compromissos ?? []).find((c) => c.ministerio_id === m.id);
          const convidados = (prox?.escalas ?? []).filter((e) => e.status !== "recusado");
          const certos = convidados.filter((e) => e.status === "confirmado").length;
          return (
            <li key={m.id}>
              <Link href={`/painel/ministerios/${m.id}`} className="superficie flex h-full flex-col gap-4 rounded-3xl p-5 hover:bg-cor-leve">
                <span className="flex items-center gap-3">
                  <span className="ladrilho"><Icone nome={m.usa_repertorio ? "musicas" : "ministerios"} cheio /></span>
                  <span className="min-w-0 flex-1"><span className="block truncate text-xl font-bold">{m.nome}</span>{varias && <span className="block truncate text-sm text-suave">{m.igreja}</span>}</span>
                  <strong className="text-2xl text-cor">{meus.length}</strong>
                </span>
                <span className="flex min-h-10 items-center gap-3">
                  {lideres.length ? <><Avatares nomes={lideres.map((l) => l.nome)} /><span className="truncate text-sm text-suave">{lideres[0].nome}{lideres.length > 1 && ` e mais ${lideres.length - 1}`}</span></> : <span className="font-medium text-erro">Sem líder</span>}
                </span>
                {prox && (
                  <span className="mt-auto">
                    <span className="flex justify-between gap-3 text-sm"><span className="truncate">{prox.titulo}, {quando(prox.inicio)}</span>{prox.escala_status === "publicada" ? <b>{certos}/{convidados.length}</b> : <b className="text-atencao">sem escala</b>}</span>
                    <span className="medidor mt-2"><i style={{ width: `${convidados.length ? (certos / convidados.length) * 100 : 0}%` }} /></span>
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </>
  );
}
