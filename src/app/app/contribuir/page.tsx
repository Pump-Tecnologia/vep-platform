import { Suspense } from "react";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { CopiarPix } from "@/app/pedido/[id]/cliente";
import { Tela } from "@/components/app/tela";
import { Cabecalho, Carregando } from "@/components/ui";
import { minhasIgrejas } from "@/lib/app/membro";
import { exigirLogin } from "@/lib/auth";
import { pixEstatico } from "@/lib/pix";

export const metadata = { title: "Contribuir" };

export default function ContribuirPage() {
  return <Suspense fallback={<Carregando />}><Contribuir /></Suspense>;
}

/** Dízimo e oferta direto na conta da igreja. O app só mostra a chave: não registra quem deu nem quanto. */
async function Contribuir() {
  const u = await exigirLogin();
  const comPix = (await minhasIgrejas(u.pessoaId)).filter((i) => i.pix_chave);
  if (!comPix.length) notFound();
  const lista = await Promise.all(comPix.map(async (i) => {
    const codigo = pixEstatico(i.pix_chave!, i.pix_nome ?? i.nome, i.cidade ?? "");
    return { ...i, codigo, qr: await QRCode.toString(codigo, { type: "svg", margin: 0 }) };
  }));
  return (
    <Tela area="financeiro">
      <Cabecalho titulo="Contribuir" arte="contribuir" voltar="/app/mais" />
      {lista.map((i) => (
        <section key={i.id} className="ingresso !flex-none">
          <div className="qr" role="img" aria-label="QR code PIX" dangerouslySetInnerHTML={{ __html: i.qr }} />
          <strong className="mt-3">{i.pix_nome ?? i.nome}</strong>
          <span className="break-all text-suave">{i.pix_chave}</span>
          <div className="mt-3"><CopiarPix codigo={i.codigo} /></div>
        </section>
      ))}
    </Tela>
  );
}
