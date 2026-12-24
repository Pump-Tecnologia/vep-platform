import { Suspense } from "react";
import { notFound } from "next/navigation";
import { Folha } from "@/components/app/folha";
import { Icone } from "@/components/icone";
import { Cabecalho, Carregando, Vazio } from "@/components/ui";
import { ministerioDoApp } from "@/lib/ministerios/acesso";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { definirMeuTom } from "@/modulos/ministerios/acoes";
import { Musica, type MusicaApp } from "@/modulos/ministerios/musica-app";

export const metadata = { title: "Músicas" };

export default function Page({ params, searchParams }: PageProps<"/app/musicas/[id]">) {
  return <Suspense fallback={<Carregando />}>{Promise.all([params, searchParams]).then(([p, s]) => <Musicas id={p.id} q={s.q} />)}</Suspense>;
}

/** Músicas do ministério. A bolinha mostra o meu tom, ou o original enquanto eu não guardar um. */
async function Musicas({ id, q: termo }: { id: string; q?: string | string[] }) {
  const busca = String(termo ?? "").trim().slice(0, 80);
  const { u, m } = await ministerioDoApp(id);
  if (!m.usa_repertorio) notFound();
  const db = supabaseAdmin();
  let q = db.from("musicas").select("id, titulo, artista, bpm, compasso, tom_original, link_cifra, link_video, cifra, letra, mapa, musica_anexos(nome, url, tipo, ordem)").eq("ministerio_id", id).eq("ativa", true).order("titulo").limit(300);
  const limpa = busca.replace(/[%,()]/g, "");
  if (limpa) q = q.or(`titulo.ilike.%${limpa}%,artista.ilike.%${limpa}%`);
  const [{ data: musicas }, { data: tons }] = await Promise.all([q, db.from("musica_tons").select("musica_id, tom").eq("pessoa_id", u.pessoaId)]);
  const meuTom = new Map((tons ?? []).map((t) => [t.musica_id, t.tom]));
  return (
    <>
      <Cabecalho titulo="Músicas" voltar="/app/ministerios" />
      <form className="flex"><input name="q" type="search" defaultValue={busca} placeholder="Buscar" aria-label="Buscar música" className="campo w-full" /></form>
      {(musicas ?? []).map((mu) => (
        <Musica key={mu.id} m={mu as unknown as MusicaApp} tom={meuTom.get(mu.id) ?? null}>
          <Folha fechaAoEnviar rotulo={`Meu tom em ${mu.titulo}`} classe="redondo claro" botao={<Icone nome="editar" />}>
            <h2 className="px-1 text-xl font-semibold">{mu.titulo}</h2>
            <form action={definirMeuTom} className="flex flex-col gap-3">
              <input type="hidden" name="musicaId" value={mu.id} />
              <label className="rotulado"><span className="px-1">Meu tom</span><input name="tom" defaultValue={meuTom.get(mu.id) ?? ""} className="campo" maxLength={4} pattern="[A-G](#|b)?m?" /></label>
              <button className="pilula preta"><span>Salvar</span><span><Icone nome="salvar" /></span></button>
            </form>
          </Folha>
        </Musica>
      ))}
      {!musicas?.length && <Vazio>{busca ? "Nenhuma música encontrada" : "Nenhuma música ainda"}</Vazio>}
    </>
  );
}
