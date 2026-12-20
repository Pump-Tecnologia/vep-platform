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
  ativo: boolean;
  ordem: number;
  evento_id: string | null;
  variacoes: VariacaoCatalogo[];
}

/** Disponível para venda agora: ativo e com estoque. */
export function disponivel(p: ProdutoCatalogo, v: VariacaoCatalogo) {
  return p.ativo && v.ativo && v.estoque > 0;
}

/** Parcelamento aceito na maquininha (crédito). */
export const MAX_PARCELAS_MAQUININHA = 12;

