import type { Categoria, Produto, UnidadeMedida } from '@/modules/products/model/product.types';

export interface CriarProdutoRepositoryPayload {
  nome: string;
  categoriaId: string | null;
  unidadeMedida: UnidadeMedida;
  precoVendaAtual: number;
  custoUnitarioAtual: number | null;
  estoqueMinimo: number;
  quantidadeInicial: number;
  observacaoAbertura: string | null;
}

export interface AtualizarProdutoRepositoryPayload {
  nome: string;
  categoriaId: string | null;
  unidadeMedida: UnidadeMedida;
  precoVendaAtual: number;
  custoUnitarioAtual: number | null;
  estoqueMinimo: number;
  ativo: boolean;
}

export interface IProductRepository {
  listarCategorias(): Promise<Categoria[]>;
  criarCategoria(nome: string): Promise<Categoria>;
  atualizarCategoria(id: string, payload: { nome: string; ativa: boolean }): Promise<Categoria>;
  alterarStatusCategoria(id: string, ativa: boolean): Promise<Categoria>;

  listarProdutos(): Promise<Produto[]>;
  obterProdutoPorId(id: string): Promise<Produto | null>;
  criarProdutoComAbertura(payload: CriarProdutoRepositoryPayload): Promise<Produto>;
  atualizarProduto(id: string, payload: AtualizarProdutoRepositoryPayload): Promise<Produto>;
  alterarStatusProduto(id: string, ativo: boolean): Promise<Produto>;
}
