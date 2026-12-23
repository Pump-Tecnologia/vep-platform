import type { NomeIcone } from "@/components/icone";

/** Cores que um evento pode ter. Todas aguentam texto branco em cima. */
export const CORES_EVENTO = ["#b0440b", "#b3261e", "#a02a45", "#8a2b6b", "#5b3a9b", "#2d4fa8", "#0b6a78", "#1f6b4a", "#7c5a00", "#33383a"] as const;

/** Desenhos que um evento pode ter. O primeiro é o padrão. */
export const ICONES_EVENTO = ["evento", "fogo", "pomba", "montanha", "microfone", "musicas", "coracao", "flor", "criancas", "cruz", "estudos", "estrela"] as const satisfies readonly NomeIcone[];

export const iconeEvento = (icone: string | null | undefined): NomeIcone =>
  (ICONES_EVENTO as readonly string[]).includes(icone ?? "") ? (icone as NomeIcone) : "evento";

/** Pinta o espaço com a cor do evento. Sem cor, vale a do tema. */
export const corEvento = (cor: string | null | undefined) => (cor ? ({ "--cor-evento": cor } as React.CSSProperties) : undefined);
