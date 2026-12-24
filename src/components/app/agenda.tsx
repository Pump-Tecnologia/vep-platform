import Link from "next/link";
import { Dia, diasDaSemana } from "@/components/app/capa";
import { Responder } from "@/components/app/responder";
import { Icone } from "@/components/icone";
import { diaDe, horaDe, semanaCheia } from "@/lib/app/datas";
import type { ItemAgenda } from "@/lib/app/agenda";
import { corEvento } from "@/lib/evento-visual";
import { responderConvocacao } from "@/modulos/ministerios/acoes-culto";

/** Um compromisso. comDia mostra a folha do dia no lugar da hora (lista curta, sem título de dia). */
export function LinhaAgenda({ i, comDia }: { i: ItemAgenda; comDia?: boolean }) {
  const folha = comDia || i.longo;
  const titulo = i.escala ? i.escala.funcao : i.titulo;
  const sobre = [folha && (i.longo ? diasDaSemana(i.inicio, i.fim!) : `${semanaCheia(diaDe(i.inicio))}, ${horaDe(i.inicio)}`), i.escala ? i.titulo : i.sobre];
  const dentro = (
    <>
      {folha ? <Dia data={i.inicio} /> : <time className="hora" dateTime={i.inicio}>{horaDe(i.inicio)}</time>}
      <div><strong>{titulo}</strong><small>{sobre.filter(Boolean).join(", ")}</small></div>
    </>
  );
  // Escala sem resposta: responde aqui mesmo
  if (i.pendente && i.escala)
    return <div className="toque"><Link href={i.href!} className="toque-meio flex items-center gap-[13px] [&>div:last-child]:min-w-0">{dentro}</Link><Responder acao={responderConvocacao} id={i.escala.id} resposta={null} /></div>;
  const cor = i.cor && <span className="marca" style={corEvento(i.cor)} />;
  return i.href ? <Link href={i.href} className="toque">{dentro}{cor}<Icone nome="ir" /></Link> : <div className="toque">{dentro}{cor}</div>;
}
