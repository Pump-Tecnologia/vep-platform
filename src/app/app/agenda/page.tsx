import { Suspense } from "react";
import { Acao } from "@/components/acao";
import { LinhaAgenda } from "@/components/app/agenda";
import { Cabecalho, Carregando, Vazio } from "@/components/ui";
import { agendaDaPessoa, type ItemAgenda } from "@/lib/app/agenda";
import { agoraMs, diaDe, diaEMes, nomeDoDia, semanaCheia } from "@/lib/app/datas";
import { exigirLogin } from "@/lib/auth";
import { meusMinisterios } from "@/lib/ministerios/acesso";

export const metadata = { title: "Agenda" };

export default function AgendaPage() {
  return <Suspense fallback={<Carregando />}><Agenda /></Suspense>;
}

async function Agenda() {
  const u = await exigirLogin();
  const [itens, ministerios] = await Promise.all([agendaDaPessoa(u.pessoaId), meusMinisterios(u.pessoaId)]);
  const agora = agoraMs();
  const dias = new Map<string, ItemAgenda[]>();
  for (const i of itens) {
    // Evento que já começou aparece em hoje
    const dia = i.longo && Date.parse(i.inicio) < agora ? diaDe(agora) : diaDe(i.inicio);
    dias.set(dia, [...(dias.get(dia) ?? []), i]);
  }
  return (
    <>
      <Cabecalho titulo="Agenda">
        {ministerios.length > 0 && <Acao href="/app/escala" icone="escala" rotulo="Minha escala" tom="faixa" />}
      </Cabecalho>
      {[...dias].sort(([a], [b]) => a.localeCompare(b)).map(([dia, lista]) => (
        <section key={dia} className="bloco-app">
          <h2>{/^(Hoje|Amanhã)$/.test(nomeDoDia(dia, agora)) ? nomeDoDia(dia, agora) : semanaCheia(dia)} <span>{diaEMes(dia)}</span></h2>
          <div className="agenda">{lista.map((i) => <LinhaAgenda key={i.chave} i={i} />)}</div>
        </section>
      ))}
      {!itens.length && <Vazio>Nada marcado</Vazio>}
    </>
  );
}
