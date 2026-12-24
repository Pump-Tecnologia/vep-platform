import { eventoPassou } from "@/lib/datas";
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
  const futuros = todos.filter((e) => !eventoPassou(e, agora));
  const passados = todos.filter((e) => eventoPassou(e, agora)).reverse();
  return (
    <>
      <Cabecalho titulo="Eventos" />
      {futuros.map((e) => {
        const dias = e.inicio ? diasAte(e.inicio, agora) : null;
        const pendente = e.ingressos.some((i) => i.status === "pendente");
        return (
          <Link key={e.id} href={`/app/eventos/${e.id}`} className="cartaz" data-espaco="evento" style={corEvento(e.cor)}>
            <div><h2>{e.nome}</h2><p>{[periodo(e.inicio, e.fim), pendente ? "falta pagar" : e.ingressos.length > 1 ? `${e.ingressos.length} ingressos` : e.ingressos.length ? "você vai" : e.local].filter(Boolean).join(", ")}</p></div>
            <div>
              <span className="conta">{dias === null ? null : dias > 0 ? <><b>{dias}</b>{dias === 1 ? "dia" : "dias"}</> : <b className="!text-[40px]">Agora</b>}</span>
              <span className="ir"><Icone nome={e.ingressos.length && !pendente ? "camera" : "ir"} /></span>
            </div>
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
                <span className="ladrilho"><Icone nome={iconeEvento(e.icone)} /></span>
                <div><strong>{e.nome}</strong><small>{periodo(e.inicio, e.fim)}</small></div>
              </Link>
            ))}
          </div>
        </section>
      )}
    </>
  );
}
