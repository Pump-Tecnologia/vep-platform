import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Acao } from "@/components/acao";
import { Tela } from "@/components/app/tela";
import { Icone } from "@/components/icone";
import { Cabecalho, Carregando } from "@/components/ui";
import { agoraMs, diasAte } from "@/lib/app/datas";
import { alcanceEquipe, esperandoEquipe } from "@/lib/app/equipe";
import { exigirLogin } from "@/lib/auth";
import { corEvento, iconeEvento } from "@/lib/evento-visual";
import { acessoPainel } from "@/lib/painel";

export const metadata = { title: "Liderança" };

export default function EquipePage() {
  return <Suspense fallback={<Carregando />}><Equipe /></Suspense>;
}

async function Equipe() {
  const u = await exigirLogin();
  const [a, n, { areas }] = await Promise.all([alcanceEquipe(u), esperandoEquipe(u), acessoPainel(u)]);
  if (!a.tem) notFound();
  const agora = agoraMs();
  const dias = (iso: string) => { const d = diasAte(iso, agora); return d > 1 ? `Em ${d} dias` : d === 1 ? "Amanhã" : "Hoje"; };
  return (
    <Tela area="igreja">
      <Cabecalho titulo="Liderança" arte="lider" voltar="/app/mais">
        {areas.size > 0 && <Acao href="/painel" icone="painel" rotulo="Abrir o painel" tom="faixa" />}
      </Cabecalho>
      <div className="mosaico">
        {a.pedidos && <Link href="/app/equipe/pedidos" data-espaco="eventos"><Icone nome="cuidado" cheio />{n > 0 ? <strong>{n}</strong> : <strong className="!text-[1.6rem]">Pedidos</strong>}{n > 0 && <span>{n === 1 ? "Pedido" : "Pedidos"}</span>}</Link>}
        {a.avisar && <Link href="/app/equipe/avisar" data-espaco="igreja"><Icone nome="mural" cheio /><strong className="!text-[1.6rem]">Avisar</strong></Link>}
        {a.lideres && <Link href="/app/equipe/lideres" data-espaco="celulas"><Icone nome="lider" cheio /><strong className="!text-[1.6rem]">Líderes</strong></Link>}
        {a.portaria.map((e) => (
          <Link key={e.id} href={`/painel/eventos/${e.id}/checkin`} data-espaco="evento" style={corEvento(e.cor)}>
            <Icone nome={iconeEvento(e.icone)} cheio />
            <strong className="!text-[1.6rem]">Check-in</strong><span>{e.nome}, {dias(e.inicio).toLowerCase()}</span>
          </Link>
        ))}
      </div>
    </Tela>
  );
}
