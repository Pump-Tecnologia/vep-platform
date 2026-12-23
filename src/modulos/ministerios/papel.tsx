import { Icone } from "@/components/icone";
import { Situacao } from "@/components/ui";
import type { Integrante, Papel } from "@/lib/ministerios/integrantes";

export const PAPEL: Record<Papel, string> = { lider: "Líder", auxiliar: "Auxiliar", membro: "Integrante" };
const STATUS: Record<string, string> = { em_teste: "Em teste", afastado: "Afastado", saiu: "Saiu" };

/** Coroa pra líder, meia estrela pra auxiliar, nada pra integrante. Só mostra situação fora do normal. */
export function PapelDe({ i }: { i: Pick<Integrante, "papel" | "status"> }) {
  return (
    <>
      {i.papel !== "membro" && <span className="papel" data-dica={PAPEL[i.papel]} role="img" aria-label={PAPEL[i.papel]}><Icone nome={i.papel === "lider" ? "lider" : "auxiliar"} cheio className="h-5 w-5" /></span>}
      {i.status !== "ativo" && <Situacao s={i.status}>{STATUS[i.status]}</Situacao>}
    </>
  );
}
