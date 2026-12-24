import { Suspense } from "react";
import { Acao } from "@/components/acao";
import { LinhaAgenda } from "@/components/app/agenda";
import { Cabecalho, Carregando, Vazio } from "@/components/ui";
import { agendaDaPessoa } from "@/lib/app/agenda";
import { agoraMs, diaDe, mesCheio } from "@/lib/app/datas";
import { exigirLogin } from "@/lib/auth";
import { meusMinisterios } from "@/lib/ministerios/acesso";

export const metadata = { title: "Agenda" };

export default function AgendaPage() {
  return <Suspense fallback={<Carregando />}><Agenda /></Suspense>;
}

async function Agenda() {
  const u = await exigirLogin();
  const [itens, ministerios] = await Promise.all([agendaDaPessoa(u.pessoaId), meusMinisterios(u.pessoaId)]);
  const meses = Map.groupBy(itens, (i) => diaDe(Math.max(Date.parse(i.inicio), agoraMs())).slice(0, 7)); // evento que já começou conta no mês de agora
  return (
    <>
      <Cabecalho titulo="Agenda" voltar="/app/mais">
        {ministerios.length > 0 && <Acao href="/app/escala" icone="escala" rotulo="Minha escala" tom="faixa" />}
      </Cabecalho>
      {[...meses].map(([mes, lista]) => (
        <section key={mes} className="bloco-app">
          <h2>{mesCheio(mes)}</h2>
          {lista.map((i) => <LinhaAgenda key={i.chave} i={i} comDia />)}
        </section>
      ))}
      {!itens.length && <Vazio>Nada marcado</Vazio>}
    </>
  );
}
