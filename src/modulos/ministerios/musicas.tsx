import { Acao, AcaoAbre } from "@/components/acao";
import { notFound } from "next/navigation";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { ministerioDoPainel } from "@/lib/ministerios/acesso";
import { criarMusica } from "./acoes";
import { agoraIso, campo } from "./ui";

/** Biblioteca de músicas do painel. No app é src/app/app/musicas. */
export async function Musicas({ id, q: termo }: { id: string; q?: string | string[] }) {
  const busca = String(termo ?? "").trim().slice(0, 80);
  const { m, edita } = await ministerioDoPainel(id);
  if (!m.usa_repertorio) notFound();
  const db = supabaseAdmin();
  let q = db.from("musicas").select("id, titulo, artista, tom_original, bpm, link_cifra, link_video").eq("ministerio_id", id).eq("ativa", true).order("titulo").limit(300);
  if (busca) q = q.or(`titulo.ilike.%${busca.replace(/[%,()]/g, "")}%,artista.ilike.%${busca.replace(/[%,()]/g, "")}%`);
  const [{ data: musicas }, { data: usos }] = await Promise.all([
    q,
    db.from("repertorio_itens").select("musica_id, compromissos!inner(inicio, ministerio_id)").eq("compromissos.ministerio_id", id).lte("compromissos.inicio", agoraIso()),
  ]);
  const ultimaVez = new Map<string, string>();
  for (const r of usos ?? []) {
    const ini = (r.compromissos as unknown as { inicio: string }).inicio;
    if ((ultimaVez.get(r.musica_id) ?? "") < ini) ultimaVez.set(r.musica_id, ini);
  }

  return (
    <>
      {edita && (
        <details className="abre">
            <AcaoAbre icone="mais" rotulo="Cadastrar música" />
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
              <Acao icone="salvar" rotulo="Salvar" />
            </form>
          </details>
      )}

      <form className="flex gap-2">
        <input name="q" defaultValue={busca} placeholder="Buscar música ou artista" className={`${campo} flex-1`} />
      </form>

      <ul className="flex flex-col gap-2">
        {(musicas ?? []).map((mu) => (
          <li key={mu.id} className="rounded-xl superficie px-5 py-4">
            <div className="flex items-start justify-between gap-2">
              <span>
                <span className="font-medium">{mu.titulo}</span>
                <span className="block text-xs text-suave">
                  {[mu.artista, mu.tom_original && `tom ${mu.tom_original}`, mu.bpm && `${mu.bpm} bpm`].filter(Boolean).join(", ")}
                  {ultimaVez.has(mu.id) && `, última vez ${new Date(ultimaVez.get(mu.id)!).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}`}
                </span>
              </span>
              <span className="flex gap-2 text-sm">
                {mu.link_cifra && (
                  <Acao href={mu.link_cifra} externo icone="texto" rotulo="Abrir cifra" tom="suave" />
                )}
                {mu.link_video && (
                  <Acao href={mu.link_video} externo icone="video" rotulo="Abrir vídeo" tom="suave" />
                )}
              </span>
            </div>
          </li>
        ))}
        {!musicas?.length && <p className="text-suave">Nenhuma música {busca ? "encontrada" : "cadastrada"}.</p>}
      </ul>
    </>
  );
}
