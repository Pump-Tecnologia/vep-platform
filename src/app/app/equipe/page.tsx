import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Acao } from "@/components/acao";
import { Atalhos, Dia } from "@/components/app/capa";
import { Tela } from "@/components/app/tela";
import { Icone } from "@/components/icone";
import { Cabecalho, Carregando } from "@/components/ui";
import { alcanceEquipe, esperandoEquipe } from "@/lib/app/equipe";
import { exigirLogin } from "@/lib/auth";
import { corEvento } from "@/lib/evento-visual";
import { acessoPainel } from "@/lib/painel";

export const metadata = { title: "Liderança" };

export default function EquipePage() {
  return <Suspense fallback={<Carregando />}><Equipe /></Suspense>;
}

async function Equipe() {
  const u = await exigirLogin();
  const [a, n, { areas }] = await Promise.all([alcanceEquipe(u), esperandoEquipe(u), acessoPainel(u)]);
  if (!a.tem) notFound();
  return (
    <Tela area="igreja">
      <Cabecalho titulo="Liderança" voltar="/app/mais">
        {areas.size > 0 && <Acao href="/painel" icone="painel" rotulo="Abrir o painel" tom="faixa" />}
      </Cabecalho>
      {a.portaria.map((e) => (
        <Link key={e.id} href={`/painel/eventos/${e.id}/checkin`} className="toque" style={corEvento(e.cor)}>
          {e.inicio && <Dia data={e.inicio} />}
          <div><strong>{e.nome}</strong><small>Check-in</small></div>
          <span className="marca" /><span className="redondo"><Icone nome="camera" /></span>
        </Link>
      ))}
      {a.pedidos && (
        <Link href="/app/equipe/pedidos" className="toque">
          <span className="ladrilho"><Icone nome="cuidado" cheio /></span>
          <div><strong>Pedidos</strong></div>
          {n > 0 && <b className="quanto" aria-label={n === 1 ? "1 esperando" : `${n} esperando`}>{n}</b>}<Icone nome="ir" />
        </Link>
      )}
      <Atalhos itens={[
        ...(a.avisar ? [{ href: "/app/equipe/avisar", nome: "Avisar", icone: "mural" as const }] : []),
        ...(a.lideres ? [{ href: "/app/equipe/lideres", nome: "Líderes", icone: "lider" as const }] : []),
      ]} />
    </Tela>
  );
}
