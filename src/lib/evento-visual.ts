import type { NomeIcone } from "@/components/icone";

/** Cores vivas que um evento, uma rede ou uma escola pode ter. Todas aguentam texto branco em cima. */
export const CORES_EVENTO = ["#f23100", "#e8001f", "#e0005f", "#b8009c", "#5b12e8", "#0a3cff", "#007f8f", "#00873a", "#a86100", "#0b0b0c"] as const;

/** Desenhos que um evento pode ter. O primeiro é o padrão. */
export const ICONES_EVENTO = ["evento", "fogo", "pomba", "montanha", "microfone", "musicas", "coracao", "flor", "criancas", "cruz", "estudos", "estrela"] as const satisfies readonly NomeIcone[];

export const iconeEvento = (icone: string | null | undefined): NomeIcone =>
  (ICONES_EVENTO as readonly string[]).includes(icone ?? "") ? (icone as NomeIcone) : "evento";

/** Pinta com a cor de quem tem identidade (evento, rede, escola). Sem cor, vale a do tema. */
export const corEvento = (cor: string | null | undefined) => (cor ? ({ "--cor-evento": cor } as React.CSSProperties) : undefined);
