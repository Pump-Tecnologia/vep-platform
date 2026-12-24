"use client";

import { useId, useState, type ReactNode } from "react";
import { Icone } from "@/components/icone";
import { CORES_EVENTO, corEvento, LETRA_NA_COR } from "@/lib/evento-visual";
import { enviarImagem } from "./acoes";

/** Reduz no aparelho: foto de celular tem 5 MB e a capa do app usa 1200px. */
async function reduzir(arquivo: File): Promise<Blob> {
  const imagem = await createImageBitmap(arquivo);
  let lado = 1200;
  for (const qualidade of [0.86, 0.78, 0.68, 0.6]) {
    const escala = Math.min(1, lado / Math.max(imagem.width, imagem.height));
    const tela = document.createElement("canvas");
    tela.width = Math.round(imagem.width * escala);
    tela.height = Math.round(imagem.height * escala);
    const desenho = tela.getContext("2d")!;
    desenho.fillStyle = "#fff"; // JPEG não tem transparência
    desenho.fillRect(0, 0, tela.width, tela.height);
    desenho.drawImage(imagem, 0, 0, tela.width, tela.height);
    const saida = await new Promise<Blob | null>((ok) => tela.toBlob(ok, "image/jpeg", qualidade));
    if (saida && saida.size < 900_000) return saida;
    lado *= 0.85;
  }
  throw new Error("Imagem grande demais.");
}

/** Cor e imagem de quem tem identidade: evento, rede e escola. Num form comum, vai nos campos cor e capa_url. */
export function CampoIdentidade({ cor, imagem, aoMudar, children }: { cor: string | null; imagem: string | null; aoMudar?: (v: { cor?: string; capa_url?: string | null }) => void; children?: ReactNode }) {
  const id = useId();
  const [v, setV] = useState({ cor, capa_url: imagem });
  const [estado, setEstado] = useState<{ enviando?: boolean; erro?: string }>({});
  const mudar = (p: { cor?: string; capa_url?: string | null }) => { setV((x) => ({ ...x, ...p })); aoMudar?.(p); };
  async function escolher(arquivo: File | undefined) {
    if (!arquivo) return;
    setEstado({ enviando: true });
    try {
      const fd = new FormData();
      fd.set("arquivo", new File([await reduzir(arquivo)], "capa.jpg", { type: "image/jpeg" }));
      const r = await enviarImagem(fd);
      if (!r?.ok) throw new Error(r?.erro);
      mudar({ capa_url: r.url! });
      setEstado({});
    } catch (e) {
      // createImageBitmap devolve erro em inglês quando o arquivo não é imagem
      setEstado({ erro: e instanceof DOMException ? "Esse arquivo não é uma imagem." : e instanceof Error && e.message ? e.message : "Não deu pra enviar." });
    }
  }
  return (
    <div className="identidade" style={corEvento(v.cor ?? CORES_EVENTO[0])}>
      <div className="identidade-capa">
        <label htmlFor={id} aria-label={v.capa_url ? "Trocar imagem" : "Enviar imagem"} aria-busy={estado.enviando} data-dica={v.capa_url ? "Trocar imagem" : "Enviar imagem"}>
          {/* eslint-disable-next-line @next/next/no-img-element -- vem do Storage já no tamanho */}
          {v.capa_url ? <img src={v.capa_url} alt="" /> : <Icone nome="imagem" cheio />}
        </label>
        <input id={id} type="file" accept="image/*" className="sr-only" disabled={estado.enviando} onChange={(e) => { escolher(e.target.files?.[0]); e.target.value = ""; }} />
        {v.capa_url && <button type="button" onClick={() => mudar({ capa_url: null })} aria-label="Tirar imagem"><Icone nome="fechar" /></button>}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        {children}
        <div className="flex flex-wrap gap-2.5" role="group" aria-label="Cor">
          {CORES_EVENTO.map((c) => <button key={c} type="button" className="cor-evento" style={{ background: LETRA_NA_COR[c] ? `linear-gradient(135deg, ${c} 50%, ${LETRA_NA_COR[c]} 50%)` : c }} aria-pressed={(v.cor ?? CORES_EVENTO[0]) === c} aria-label={`Cor ${c}`} onClick={() => mudar({ cor: c })} />)}
        </div>
        {estado.erro && <p role="alert" className="text-sm text-erro">{estado.erro}</p>}
      </div>
      {!aoMudar && <><input type="hidden" name="cor" value={v.cor ?? ""} /><input type="hidden" name="capa_url" value={v.capa_url ?? ""} /></>}
    </div>
  );
}
