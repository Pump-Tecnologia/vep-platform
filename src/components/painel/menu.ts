import type { AreaId } from "@/lib/permissoes";

/** Frentes do painel, na ordem em que aparecem. O nome de cada área mora só aqui. Ícone e cor: ui.tsx e tema.css. */
export const MENU: { area: AreaId; href: string; nome: string }[] = [
  { area: "eventos", href: "/painel/eventos", nome: "Eventos" },
  { area: "celulas", href: "/painel/celulas", nome: "Células" },
  { area: "escola", href: "/painel/escola", nome: "Escola" },
  { area: "ministerios", href: "/painel/ministerios", nome: "Ministérios" },
  { area: "loja", href: "/painel/loja", nome: "Loja" },
  { area: "pessoas", href: "/painel/pessoas", nome: "Pessoas" },
  { area: "financeiro", href: "/painel/financeiro", nome: "Financeiro" },
  { area: "config", href: "/painel/configuracoes", nome: "Configurações" },
];
