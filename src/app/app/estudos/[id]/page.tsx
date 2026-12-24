import { Carregando } from "@/components/ui";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { Capa, Dia } from "@/components/app/capa";
import { Icone } from "@/components/icone";
import { estudoVisivel, minhaCelula } from "@/lib/celulas/minha";
import { exigirLogin } from "@/lib/auth";
import { Cabecalho } from "@/modulos/celulas/ui";

export const metadata = { title: "Estudo" };

export default function EstudoPage({ params }: PageProps<"/app/estudos/[id]">) {
  return (
    <>
      <Suspense fallback={<Carregando />}>
        <Estudo params={params} />
      </Suspense>
    </>
  );
}

async function Estudo({ params }: { params: PageProps<"/app/estudos/[id]">["params"] }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const u = await exigirLogin();
  const e = await estudoVisivel(u, id);
  if (!e) notFound();
  const rede = (await minhaCelula(u.pessoaId))?.rede;
  return (
    <>
      <Cabecalho titulo="Estudo da semana" voltar="/app/celula" />
      <Capa cor={rede?.cor} imagem={rede?.capa_url} topo={<><Dia data={`${e.semana}T12:00:00-03:00`} grande /><div><strong>{e.titulo}</strong></div></>}>
        {e.arquivo_url && <a href={e.arquivo_url} target="_blank" rel="noreferrer" className="pilula"><span>Abrir o PDF</span><span><Icone nome="ir" /></span></a>}
      </Capa>
      {e.texto && <article className="bloco whitespace-pre-wrap leading-relaxed">{e.texto}</article>}
    </>
  );
}
