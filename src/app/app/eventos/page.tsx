import { Suspense } from "react";
import { Capinha, CapaEvento } from "@/components/app/capa";
import { Icone } from "@/components/icone";
import { Cabecalho, Carregando, Vazio } from "@/components/ui";
import { agoraMs } from "@/lib/app/datas";
import { eventosDoApp, type Ingresso } from "@/lib/app/eventos";
import { exigirLogin } from "@/lib/auth";
import { eventoPassou } from "@/lib/datas";

export const metadata = { title: "Eventos" };

export default function EventosPage() {
  return <Suspense fallback={<Carregando />}><Eventos /></Suspense>;
}

async function Eventos() {
  const u = await exigirLogin();
  const agora = agoraMs();
  const todos = await eventosDoApp(u.pessoaId);
  const [primeiro, ...futuros] = todos.filter((e) => !eventoPassou(e, agora));
  const passados = todos.filter((e) => eventoPassou(e, agora)).reverse();
  return (
    <>
      <Cabecalho titulo="Eventos" />
      {primeiro ? <CapaEvento e={primeiro} href={`/app/eventos/${primeiro.id}`}><Inscrito ingressos={primeiro.ingressos} /></CapaEvento> : <Vazio>Nenhum evento aberto</Vazio>}
      {futuros.length > 0 && <div className="capinhas">{futuros.map((e) => <Capinha key={e.id} href={`/app/eventos/${e.id}`} cor={e.cor} imagem={e.capa_url} nome={e.nome} inicio={e.inicio} fim={e.fim} />)}</div>}
      {passados.length > 0 && (
        <section className="bloco-app">
          <h2>Já fui</h2>
          <div className="capinhas">{passados.map((e) => <Capinha key={e.id} href={`/app/eventos/${e.id}`} cor={e.cor} imagem={e.capa_url} nome={e.nome} inicio={e.inicio} fim={e.fim} />)}</div>
        </section>
      )}
    </>
  );
}

function Inscrito({ ingressos }: { ingressos: Ingresso[] }) {
  const confirmado = ingressos.some((i) => i.status === "confirmada");
  return (
    <div className="lado-a-lado">
      {ingressos.length > 0 && (confirmado ? <span className="etiqueta"><Icone nome="salvar" />Inscrito</span> : <span className="etiqueta"><Icone nome="relogio" />Falta pagar</span>)}
      <span className="redondo ml-auto"><Icone nome="ir" /></span>
    </div>
  );
}
