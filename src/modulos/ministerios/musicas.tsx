import { Acao, AcaoAbre } from "@/components/acao";
import { notFound } from "next/navigation";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { ministerioDoApp, ministerioDoPainel } from "@/lib/ministerios/acesso";
import { criarMusica, definirMeuTom } from "./acoes";
import { Cabecalho, agoraIso, campo } from "./ui";

/** Biblioteca de músicas: no painel cadastra; no app cada um guarda o próprio tom. */
export async function Musicas({ id, ambiente, q: termo }: { id: string; ambiente: "app" | "painel"; q?: string | string[] }) {
  const busca = String(termo ?? "").trim().slice(0, 80);
  const painel = ambiente === "painel";
  const { u, m, edita } = painel ? await ministerioDoPainel(id) : { ...(await ministerioDoApp(id)), edita: false };
  if (!m.usa_repertorio) notFound();
  const db = supabaseAdmin();
  let q = db.from("musicas").select("id, titulo, artista, tom_original, bpm, link_cifra, link_video").eq("ministerio_id", id).eq("ativa", true).order("titulo").limit(300);
  if (busca) q = q.or(`titulo.ilike.%${busca.replace(/[%,()]/g, "")}%,artista.ilike.%${busca.replace(/[%,()]/g, "")}%`);
  const [{ data: musicas }, { data: tons }, { data: usos }] = await Promise.all([
    q,
    db.from("musica_tons").select("musica_id, tom").eq("pessoa_id", u.pessoaId),
    db.from("repertorio_itens").select("musica_id, compromissos!inner(inicio, ministerio_id)").eq("compromissos.ministerio_id", id).lte("compromissos.inicio", agoraIso()),
  ]);
  const meuTom = new Map((tons ?? []).map((t) => [t.musica_id, t.tom]));
  const ultimaVez = new Map<string, string>();
  for (const r of usos ?? []) {
    const ini = (r.compromissos as unknown as { inicio: string }).inicio;
    if ((ultimaVez.get(r.musica_id) ?? "") < ini) ultimaVez.set(r.musica_id, ini);
  }

  return (
    <>
      {!painel && <Cabecalho titulo="Músicas" sobre={m.nome} voltar="/app/escala" />}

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
            {!painel && <form action={definirMeuTom} className="mt-2 flex items-center gap-2 text-sm">
              <input type="hidden" name="musicaId" value={mu.id} />
              <span className="text-suave">Meu tom</span>
              <input name="tom" defaultValue={meuTom.get(mu.id) ?? ""} aria-label="Meu tom" className={`${campo} w-16 py-1 text-sm`} maxLength={4} />
              <Acao icone="salvar" rotulo="Salvar" tom="suave" />
            </form>}
          </li>
        ))}
        {!musicas?.length && <p className="text-suave">Nenhuma música {busca ? "encontrada" : "cadastrada"}.</p>}
      </ul>
    </>
  );
}
