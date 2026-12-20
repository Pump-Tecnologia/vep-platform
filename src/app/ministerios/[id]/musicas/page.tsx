import { Suspense } from "react";
import { notFound } from "next/navigation";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { ministerioDaPagina } from "@/lib/ministerios/acesso";
import { criarMusica, definirMeuTom } from "../../acoes";
import { Cabecalho, Cartao, botao, campo } from "../../ui";

export default function Page({ params, searchParams }: PageProps<"/ministerios/[id]/musicas">) {
  return (
    <Suspense fallback={<p className="text-slate-500">Carregando…</p>}>
      <Musicas params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Musicas({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { id } = await params;
  const busca = String((await searchParams).q ?? "").trim().slice(0, 80);
  const { u, m, lider } = await ministerioDaPagina(id);
  if (!m.usa_repertorio) notFound();
  const db = supabaseAdmin();
  let q = db.from("musicas").select("id, titulo, artista, tom_original, bpm, link_cifra, link_video").eq("ministerio_id", id).eq("ativa", true).order("titulo").limit(300);
  if (busca) q = q.or(`titulo.ilike.%${busca.replace(/[%,()]/g, "")}%,artista.ilike.%${busca.replace(/[%,()]/g, "")}%`);
  const [{ data: musicas }, { data: tons }, { data: usos }] = await Promise.all([
    q,
    db.from("musica_tons").select("musica_id, tom").eq("pessoa_id", u.pessoaId),
    db.from("repertorio_itens").select("musica_id, compromissos!inner(inicio, ministerio_id)").eq("compromissos.ministerio_id", id),
  ]);
  const meuTom = new Map((tons ?? []).map((t) => [t.musica_id, t.tom]));
  const ultimaVez = new Map<string, string>();
  for (const r of usos ?? []) {
    const ini = (r.compromissos as unknown as { inicio: string }).inicio;
    if ((ultimaVez.get(r.musica_id) ?? "") < ini) ultimaVez.set(r.musica_id, ini);
  }

  return (
    <>
      <Cabecalho titulo={`Músicas · ${m.nome}`} voltar={`/ministerios/${id}`} />

      {lider && (
        <Cartao>
          <details>
            <summary className="cursor-pointer font-semibold">Cadastrar música</summary>
            <form action={criarMusica} className="mt-3 grid grid-cols-2 gap-2">
              <input type="hidden" name="ministerioId" value={id} />
              <input name="titulo" required placeholder="Título" className={`${campo} col-span-2`} />
              <input name="artista" placeholder="Artista/ministério" className={campo} />
              <div className="flex gap-2">
                <input name="tom" placeholder="Tom (G, F#m)" className={`${campo} w-full`} maxLength={4} />
                <input name="bpm" type="number" placeholder="BPM" className={`${campo} w-full`} min={30} max={260} />
              </div>
              <input name="linkCifra" type="url" placeholder="Link da cifra (https://…)" className={`${campo} col-span-2`} />
              <input name="linkVideo" type="url" placeholder="Link do YouTube/Spotify" className={`${campo} col-span-2`} />
              <button className={`${botao} col-span-2`}>Salvar</button>
            </form>
          </details>
        </Cartao>
      )}

      <form className="flex gap-2">
        <input name="q" defaultValue={busca} placeholder="Buscar música ou artista" className={`${campo} flex-1`} />
      </form>

      <ul className="flex flex-col gap-2">
        {(musicas ?? []).map((mu) => (
          <li key={mu.id} className="rounded-xl border border-slate-200 bg-white p-3">
            <div className="flex items-start justify-between gap-2">
              <span>
                <span className="font-medium">{mu.titulo}</span>
                <span className="block text-xs text-slate-500">
                  {[mu.artista, mu.tom_original && `tom ${mu.tom_original}`, mu.bpm && `${mu.bpm} bpm`].filter(Boolean).join(" · ")}
                  {ultimaVez.has(mu.id) && ` · última vez ${new Date(ultimaVez.get(mu.id)!).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}`}
                </span>
              </span>
              <span className="flex gap-2 text-sm">
                {mu.link_cifra && (
                  <a href={mu.link_cifra} target="_blank" rel="noopener noreferrer" className="underline">
                    cifra
                  </a>
                )}
                {mu.link_video && (
                  <a href={mu.link_video} target="_blank" rel="noopener noreferrer" className="underline">
                    vídeo
                  </a>
                )}
              </span>
            </div>
            <form action={definirMeuTom} className="mt-2 flex items-center gap-2 text-sm">
              <input type="hidden" name="musicaId" value={mu.id} />
              <span className="text-slate-500">Meu tom:</span>
              <input name="tom" defaultValue={meuTom.get(mu.id) ?? ""} placeholder="—" className={`${campo} w-16 py-1 text-sm`} maxLength={4} />
              <button className="text-slate-600 underline">salvar</button>
            </form>
          </li>
        ))}
        {!musicas?.length && <p className="text-slate-500">Nenhuma música {busca ? "encontrada" : "cadastrada"}.</p>}
      </ul>
    </>
  );
}
