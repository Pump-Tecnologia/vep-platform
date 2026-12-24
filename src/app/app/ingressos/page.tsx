import { Suspense } from "react";
import { CapaEvento } from "@/components/app/capa";
import { GuardarTela } from "@/components/app/offline";
import { Cabecalho, Carregando, Vazio } from "@/components/ui";
import { bilhetes, qrDosIngressos } from "@/lib/app/bilhetes";
import { agoraMs } from "@/lib/app/datas";
import { eventosDoApp } from "@/lib/app/eventos";
import { exigirLogin } from "@/lib/auth";
import { eventoPassou } from "@/lib/datas";
import { Ingressos } from "../eventos/[id]/partes";

export const metadata = { title: "Ingressos" };

export default function IngressosPage() {
  return <Suspense fallback={<Carregando />}><MeusIngressos /></Suspense>;
}

/** Atalho da barra: os ingressos de quem já comprou, um evento por bloco. O toque abre o QR. */
async function MeusIngressos() {
  const u = await exigirLogin();
  const agora = agoraMs();
  const eventos = (await eventosDoApp(u.pessoaId)).filter((e) => e.ingressos.length && !eventoPassou(e, agora));
  const qrs = await Promise.all(eventos.map((e) => qrDosIngressos(e.ingressos.filter((i) => i.status === "confirmada"))));
  return (
    <>
      <Cabecalho titulo="Ingressos" />
      {eventos.length > 0 && <GuardarTela />}
      {eventos.map((e, k) => <CapaEvento key={e.id} e={e}><Ingressos lista={bilhetes(e.ingressos, qrs[k])} /></CapaEvento>)}
      {!eventos.length && <Vazio>Nenhum ingresso ainda</Vazio>}
    </>
  );
}
