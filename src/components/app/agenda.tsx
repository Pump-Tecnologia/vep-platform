import Link from "next/link";
import { Icone } from "@/components/icone";
import { diaDe, horaDe, mesCurto, numeroDoDia, periodo, semanaCurta } from "@/lib/app/datas";
import type { ItemAgenda } from "@/lib/app/agenda";
import { corEvento } from "@/lib/evento-visual";

/** Um compromisso. comDia mostra o dia no lugar da hora (lista curta, sem título de dia). */
export function LinhaAgenda({ i, comDia }: { i: ItemAgenda; comDia?: boolean }) {
  const dia = diaDe(i.inicio);
  const dentro = (
    <>
      <time dateTime={i.inicio} className={comDia || i.longo ? undefined : "hora"}>
        {comDia || i.longo ? <>{Number(numeroDoDia(dia))}<small>{i.longo ? mesCurto(dia) : semanaCurta(dia)}</small></> : horaDe(i.inicio)}
      </time>
      <div>
        <strong>{i.titulo}</strong>
        <span>{[i.longo ? periodo(i.inicio, i.fim!) : comDia && horaDe(i.inicio), i.sobre].filter(Boolean).join(", ")}</span>
      </div>
      {i.pendente ? <Icone nome="alerta" cheio /> : i.href && <Icone nome="ir" />}
    </>
  );
  const comum = { className: "agenda-item", "data-espaco": i.area, "data-pendente": i.pendente || undefined, style: corEvento(i.cor) };
  return i.href ? <Link href={i.href} {...comum}>{dentro}</Link> : <div {...comum}>{dentro}</div>;
}
