import type { NomeIcone } from "@/components/icone";

/** Cores vivas que um evento, uma rede ou uma escola pode ter, as das telas aprovadas. Branco em cima só em letra grande ou em botão. */
export const CORES_EVENTO = ["#ff3307", "#ff6a00", "#ffc400", "#e8001f", "#f5006a", "#b8009c", "#5b12e8", "#0a3cff", "#00a58e", "#00a838", "#008cff", "#0b0b0c"] as const;

/** Desenhos que um evento pode ter. O primeiro é o padrão. */
export const ICONES_EVENTO = ["evento", "fogo", "pomba", "montanha", "microfone", "musicas", "coracao", "flor", "criancas", "cruz", "estudos", "estrela"] as const satisfies readonly NomeIcone[];

export const iconeEvento = (icone: string | null | undefined): NomeIcone =>
  (ICONES_EVENTO as readonly string[]).includes(icone ?? "") ? (icone as NomeIcone) : "evento";

/** Cor clara não segura letra branca: a letra vem na cor que faz par. Amarelo é com azul (Escola de Células). */
export const LETRA_NA_COR: Partial<Record<string, string>> = { "#ffc400": "#0a2fd6" };

/** Pinta com a cor de quem tem identidade (evento, rede, escola). Sem cor, vale a do tema. */
export const corEvento = (cor: string | null | undefined) => (cor ? ({ "--cor-evento": cor, "--na-cor": LETRA_NA_COR[cor] ?? "#fff" } as React.CSSProperties) : undefined);
