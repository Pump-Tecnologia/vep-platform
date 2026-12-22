import type { AreaId } from "@/lib/permissoes";

/** Menu principal do painel, na ordem em que aparece. O texto de cada área mora só aqui. */
export const MENU: { area: AreaId; href: string; nome: string }[] = [
  { area: "pessoas", href: "/painel/pessoas", nome: "Pessoas" },
  { area: "celulas", href: "/painel/celulas", nome: "Células" },
  { area: "escola", href: "/painel/escola", nome: "Escola" },
  { area: "ministerios", href: "/painel/ministerios", nome: "Ministérios" },
  { area: "eventos", href: "/painel/eventos", nome: "Eventos" },
  { area: "loja", href: "/painel/loja", nome: "Loja" },
  { area: "financeiro", href: "/painel/financeiro", nome: "Financeiro" },
  { area: "config", href: "/painel/configuracoes", nome: "Configurações" },
];
