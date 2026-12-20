/** Tipos e regras da loja que valem no servidor e no navegador. */
export const CATEGORIAS = {
  vestuario: "Vestuário",
  livro: "Livros",
  acessorio: "Acessórios",
  evento: "Eventos",
  outro: "Outros",
} as const;
export type Categoria = keyof typeof CATEGORIAS;

export interface VariacaoCatalogo {
  id: string;
  nome: string;
  valor_centavos: number;
  estoque: number;
  ativo: boolean;
  ordem: number;
  sku: string | null;
}

export interface ProdutoCatalogo {
  id: string;
  nome: string;
  descricao: string | null;
  foto_url: string | null;
  categoria: Categoria;
  sob_encomenda: boolean;
  encomenda_ate: string | null;
  ativo: boolean;
  ordem: number;
  evento_id: string | null;
  variacoes: VariacaoCatalogo[];
}

/** Disponível para venda agora: tem estoque ou é encomenda dentro do prazo. */
export function disponivel(p: ProdutoCatalogo, v: VariacaoCatalogo, agora = Date.now()) {
  if (!p.ativo || !v.ativo) return false;
  if (p.sob_encomenda) return !p.encomenda_ate || new Date(p.encomenda_ate).getTime() > agora;
  return v.estoque > 0;
}

