import type { EspacoId } from "@/components/ui";
import { corEvento } from "@/lib/evento-visual";

/** Tela do app com a cor de uma frente (ou de um evento). Sem ela, vale a cor geral da igreja. */
export function Tela({ area, cor, children }: { area: EspacoId | "evento"; cor?: string | null; children: React.ReactNode }) {
  return <div className="tela espaco espaco-estreito" data-espaco={area} style={corEvento(cor)}>{children}</div>;
}
