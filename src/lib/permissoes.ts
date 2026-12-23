/**
 * Catálogo de áreas e permissões do painel. É a única fonte: o menu, a tela de
 * perfis e a checagem das páginas/APIs saem daqui. Permissão = "area.acao".
 *
 * Pra criar uma área nova: acrescente aqui e em src/components/painel/menu.ts.
 */
export const AREAS = [
  {
    id: "pessoas",
    nome: "Pessoas",
    acoes: [
      { id: "ver", nome: "Ver o cadastro" },
      { id: "editar", nome: "Cadastrar e editar" },
      { id: "avisar", nome: "Mandar avisos pra igreja" },
      { id: "cuidar", nome: "Ver e atender pedidos de oração, conversa, batismo e visita" },
    ],
  },
  {
    id: "celulas",
    nome: "Células",
    acoes: [
      { id: "ver", nome: "Ver redes, células e indicadores" },
      { id: "editar", nome: "Criar e editar redes e células" },
      { id: "estudos", nome: "Publicar estudos" },
    ],
  },
  {
    id: "escola",
    nome: "Escola",
    acoes: [
      { id: "ver", nome: "Ver turmas e frequência" },
      { id: "editar", nome: "Criar turmas, matricular e fazer chamada" },
    ],
  },
  {
    id: "ministerios",
    nome: "Ministérios",
    acoes: [
      { id: "ver", nome: "Ver agenda e escalas" },
      { id: "editar", nome: "Montar escalas e cuidar dos membros" },
    ],
  },
  {
    id: "eventos",
    nome: "Eventos",
    acoes: [
      { id: "ver", nome: "Ver eventos e inscritos" },
      { id: "editar", nome: "Criar, editar, importar e distribuir quartos" },
      { id: "vender", nome: "Vender no balcão" },
      { id: "checkin", nome: "Fazer check-in" },
    ],
  },
  {
    id: "loja",
    nome: "Loja",
    acoes: [
      { id: "vender", nome: "Vender e entregar" },
      { id: "produtos", nome: "Produtos e estoque" },
      { id: "caixa", nome: "Ver o caixa" },
    ],
  },
  {
    id: "financeiro",
    nome: "Financeiro",
    acoes: [
      { id: "ver", nome: "Ver pedidos, pagamentos e valores" },
      { id: "baixar", nome: "Dar baixa e gerar cobrança" },
      { id: "cancelar", nome: "Cancelar pedidos" },
      { id: "reembolsar", nome: "Reembolsar" },
    ],
  },
  {
    id: "config",
    nome: "Configurações",
    acoes: [
      { id: "acessos", nome: "Dar e tirar acesso das pessoas" },
      { id: "igrejas", nome: "Editar igrejas" },
      { id: "lembretes", nome: "Ajustar lembretes" },
    ],
  },
] as const;

type Area = (typeof AREAS)[number];
export type AreaId = Area["id"];
export type Permissao = { [A in Area as A["id"]]: `${A["id"]}.${A["acoes"][number]["id"]}` }[AreaId];

export const TODAS_PERMISSOES = AREAS.flatMap((a) => a.acoes.map((c) => `${a.id}.${c.id}`)) as Permissao[];

/** Permissões por igreja. "*" = acesso total naquela igreja. */
export type Permissoes = Record<string, string[]>;

/** Tem alguma das permissões naquela igreja? */
export function pode(p: Permissoes, igrejaId: string, quais: Permissao | Permissao[]) {
  const minhas = p[igrejaId];
  if (!minhas) return false;
  return minhas.includes("*") || [quais].flat().some((q) => minhas.includes(q));
}

/** Igrejas onde tem alguma das permissões. */
export function igrejasCom(p: Permissoes, quais: Permissao | Permissao[]) {
  return Object.keys(p).filter((id) => pode(p, id, quais));
}
