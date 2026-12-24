import { Folha } from "@/components/app/folha";
import { Icone } from "@/components/icone";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { Musica, type MusicaApp } from "@/modulos/ministerios/musica-app";
import { adicionarRepertorio, enviarRepertorio, removerRepertorio } from "@/modulos/ministerios/acoes";

/** Músicas do culto, com o tom de quem vai cantar. O ministro do dia monta e manda pra liderança. */
export async function Repertorio({ compromissoId, ministerioId, edita }: { compromissoId: string; ministerioId: string; edita: boolean }) {
  const db = supabaseAdmin();
  const [{ data: c }, { data }, { data: musicas }] = await Promise.all([
    db.from("compromissos").select("repertorio_status").eq("id", compromissoId).single(),
    db.from("repertorio_itens").select("id, tom, observacao, musicas(id, titulo, artista, bpm, compasso, tom_original, link_cifra, link_video, cifra, letra, mapa, musica_anexos(nome, url, tipo, ordem))").eq("compromisso_id", compromissoId).order("ordem"),
    edita ? db.from("musicas").select("id, titulo, artista").eq("ministerio_id", ministerioId).eq("ativa", true).order("titulo") : Promise.resolve({ data: [] }),
  ]);
  const itens = data ?? [];
  const status = c?.repertorio_status ?? "rascunho";
  const mexe = edita && status !== "aprovado";
  if (!itens.length && !mexe) return null;
  return (
    <section className="bloco-app">
      <div className="titulo-app">
        <h2>Repertório</h2>
        {edita && status !== "rascunho" && <span className="etiqueta !bg-superficie">{status === "aprovado" ? "Aprovado" : "Em aprovação"}</span>}
      </div>
      {itens.map((i) => (
        <Musica key={i.id} m={i.musicas as unknown as MusicaApp} tom={i.tom} nota={i.observacao}>
          {mexe && (
            <form action={removerRepertorio}>
              <input type="hidden" name="compromissoId" value={compromissoId} /><input type="hidden" name="itemId" value={i.id} />
              <button className="redondo claro" aria-label="Tirar do repertório"><Icone nome="fechar" /></button>
            </form>
          )}
        </Musica>
      ))}
      {mexe && (
        <div className="flex gap-2">
          <Folha fechaAoEnviar rotulo="Adicionar música" classe="pilula !bg-superficie" botao={<><span>Adicionar</span><span><Icone nome="mais" /></span></>}>
            <h2 className="px-1 text-xl font-semibold">Adicionar música</h2>
            <form action={adicionarRepertorio} className="flex flex-col gap-3">
              <input type="hidden" name="compromissoId" value={compromissoId} />
              <select name="musicaId" required aria-label="Música" className="campo w-full">
                {(musicas ?? []).map((m) => <option key={m.id} value={m.id}>{m.titulo}{m.artista ? `, ${m.artista}` : ""}</option>)}
              </select>
              <label className="rotulado"><span className="px-1">Tom</span><input name="tom" className="campo" maxLength={4} /></label>
              <button className="pilula preta"><span>Adicionar</span><span><Icone nome="mais" /></span></button>
            </form>
          </Folha>
          {status === "rascunho" && itens.length > 0 && (
            <form action={enviarRepertorio} className="flex flex-1">
              <input type="hidden" name="compromissoId" value={compromissoId} />
              <button className="pilula preta"><span>Enviar</span><span><Icone nome="ir" /></span></button>
            </form>
          )}
        </div>
      )}
    </section>
  );
}
