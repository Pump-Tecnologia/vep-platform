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
  const agora = agoraMs();
  const dias = (iso: string) => { const d = diasAte(iso, agora); return d > 1 ? `Em ${d} dias` : d === 1 ? "Amanhã" : "Hoje"; };
  return (
    <Tela area="igreja">
      <Cabecalho titulo="Liderança" voltar="/app/mais">
        {areas.size > 0 && <Acao href="/painel" icone="painel" rotulo="Abrir o painel" tom="faixa" />}
      </Cabecalho>
      <div className="atalhos">
        {a.pedidos && (
          <Link href="/app/equipe/pedidos" className={n > 0 ? "largo" : ""}>
            <span className="cima"><Icone nome="cuidado" />{n > 0 && <b aria-hidden>{n}</b>}</span>
            <span>Pedidos{n > 0 && <small>{n === 1 ? "1 esperando" : `${n} esperando`}</small>}</span>
          </Link>
        )}
        {a.avisar && <Link href="/app/equipe/avisar"><Icone nome="mural" />Avisar</Link>}
        {a.lideres && <Link href="/app/equipe/lideres"><Icone nome="lider" />Líderes</Link>}
        {a.portaria.map((e) => (
          <Link key={e.id} href={`/painel/eventos/${e.id}/checkin`} data-espaco="evento" style={corEvento(e.cor)}>
            <Icone nome="camera" />
            <span>Check-in<small>{e.nome}, {dias(e.inicio).toLowerCase()}</small></span>
          </Link>
        ))}
      </div>
    </Tela>
  );
}
