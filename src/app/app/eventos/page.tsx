import { Suspense } from "react";
import Link from "next/link";
import { Icone } from "@/components/icone";
import { Cabecalho, Carregando, Vazio } from "@/components/ui";
import { agoraMs, diasAte, periodo } from "@/lib/app/datas";
import { eventosDoApp } from "@/lib/app/eventos";
import { exigirLogin } from "@/lib/auth";
import { corEvento, iconeEvento } from "@/lib/evento-visual";

export const metadata = { title: "Eventos" };

export default function EventosPage() {
  return <Suspense fallback={<Carregando />}><Eventos /></Suspense>;
}

async function Eventos() {
  const u = await exigirLogin();
  const agora = agoraMs();
  const todos = await eventosDoApp(u.pessoaId);
  const futuros = todos.filter((e) => Date.parse(e.fim) > agora);
  const passados = todos.filter((e) => Date.parse(e.fim) <= agora).reverse();
  return (
    <>
      <Cabecalho titulo="Eventos" arte="eventos" />
      {futuros.map((e) => {
        const dias = diasAte(e.inicio, agora);
        const pendente = e.ingressos.some((i) => i.status === "pendente");
        return (
          <Link key={e.id} href={`/app/eventos/${e.id}`} className="destaque" data-espaco="evento" style={corEvento(e.cor)}>
            <Icone nome={iconeEvento(e.icone)} cheio />
            <strong className="!text-[2rem]">{e.nome}</strong>
            <span className="destaque-nome">{periodo(e.inicio, e.fim)}{dias > 0 && `, ${dias === 1 ? "amanhã" : `em ${dias} dias`}`}</span>
            <span className="destaque-sobre">{pendente ? "Pagamento pendente" : e.ingressos.length ? (e.ingressos.length > 1 ? `${e.ingressos.length} ingressos` : "Você vai") : e.local}</span>
            <span className="destaque-ir"><Icone nome={e.ingressos.length && !pendente ? "camera" : "ir"} /></span>
          </Link>
        );
      })}
      {!futuros.length && <Vazio>Nenhum evento aberto</Vazio>}
      {passados.length > 0 && (
        <section className="bloco-app">
          <h2>Já fui</h2>
          <div className="toques">
            {passados.map((e) => (
              <Link key={e.id} href={`/app/eventos/${e.id}`} className="toque" data-espaco="evento" style={corEvento(e.cor)}>
                <span className="ladrilho"><Icone nome={iconeEvento(e.icone)} cheio /></span>
                <div><strong>{e.nome}</strong><small>{periodo(e.inicio, e.fim)}</small></div>
              </Link>
            ))}
          </div>
        </section>
      )}
    </>
  );
}
