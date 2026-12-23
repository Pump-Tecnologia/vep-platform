import Link from "next/link";
import { Icone } from "@/components/icone";
import { diaDe, horaDe, mesCurto, nomeDoDia, numeroDoDia, periodo } from "@/lib/app/datas";
import type { ItemAgenda } from "@/lib/app/agenda";

/** Um compromisso. comDia mostra a data no quadradinho (lista curta, sem título de dia). */
export function LinhaAgenda({ i, comDia }: { i: ItemAgenda; comDia?: boolean }) {
  const dia = diaDe(i.inicio);
  const dentro = (
    <>
      <time dateTime={i.inicio}>
        {comDia || i.longo ? <><small>{mesCurto(dia)}</small>{numeroDoDia(dia)}</> : horaDe(i.inicio)}
      </time>
      <div>
        <strong>{i.titulo}</strong>
        <span>{[i.longo ? periodo(i.inicio, i.fim!) : comDia && `${nomeDoDia(dia).split(",")[0]}, ${horaDe(i.inicio)}`, i.sobre].filter(Boolean).join(" · ")}</span>
      </div>
      {i.pendente ? <Icone nome="alerta" cheio /> : i.href && <Icone nome="ir" />}
    </>
  );
  const comum = { className: "agenda-item", "data-espaco": i.area, "data-pendente": i.pendente || undefined };
  return i.href ? <Link href={i.href} {...comum}>{dentro}</Link> : <div {...comum}>{dentro}</div>;
}
