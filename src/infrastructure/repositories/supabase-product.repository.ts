import type { PostgrestError, SupabaseClient } from '@supabase/supabase-js';
import type { Categoria, Produto, UnidadeMedida } from '@/modules/products/model/product.types';
import type {
  AtualizarProdutoRepositoryPayload,
  CriarProdutoRepositoryPayload,
  IProductRepository,
} from '@/modules/products/service/product.repository';
import { AppError } from '@/shared/types/errors';

interface CategoriaCatalogoRow {
  id: string;
  estabelecimento_id: string;
  nome: string;
  nome_normalizado: string;
  ativa: boolean;
  produtos_vinculados?: number | string;
  criado_em: string;
  atualizado_em: string;
}

interface ProdutoCatalogoRow {
  id: string;
  estabelecimento_id: string;
  categoria_id: string | null;
  categoria_nome?: string | null;
  categoria_ativa?: boolean | null;
  codigo_referencia: string;
  nome: string;
  unidade_medida: UnidadeMedida;
  preco_venda_atual: number | string;
  custo_unitario_atual: number | string | null;
  estoque_atual: number | string;
  estoque_minimo: number | string;
  ativo: boolean;
  tem_historico?: boolean;
  criado_em: string;
  atualizado_em: string;
}

function mapCategoria(row: CategoriaCatalogoRow): Categoria {
  return {
    id: row.id,
    estabelecimentoId: row.estabelecimento_id,
    nome: row.nome,
    nomeNormalizado: row.nome_normalizado,
    ativa: row.ativa,
    produtosVinculados: Number(row.produtos_vinculados ?? 0),
    criadoEm: row.criado_em,
    atualizadoEm: row.atualizado_em,
  };
}

function mapProduto(row: ProdutoCatalogoRow): Produto {
  return {
    id: row.id,
    estabelecimentoId: row.estabelecimento_id,
    categoriaId: row.categoria_id,
    categoriaNome: row.categoria_nome ?? null,
    categoriaAtiva: row.categoria_ativa ?? null,
    codigoReferencia: row.codigo_referencia,
    nome: row.nome,
    unidadeMedida: row.unidade_medida,
    precoVendaAtual: Number(row.preco_venda_atual),
    custoUnitarioAtual:
      row.custo_unitario_atual === null || row.custo_unitario_atual === undefined
        ? null
        : Number(row.custo_unitario_atual),
    estoqueAtual: Number(row.estoque_atual),
    estoqueMinimo: Number(row.estoque_minimo),
    ativo: row.ativo,
    temHistorico: Boolean(row.tem_historico ?? false),
    criadoEm: row.criado_em,
    atualizadoEm: row.atualizado_em,
  };
}

function mapPostgrestError(error: PostgrestError, fallbackMessage: string): AppError {
  if (error.code === '42501') {
    return new AppError(
      'UNAUTHENTICATED',
      'Sua sessão não possui permissão para realizar esta operação.',
      error,
    );
  }
  if (error.code === '23505') {
    if (error.message.includes('categoria_nome_normalizado_unico')) {
      return new AppError(
        'DUPLICATE_CATEGORY',
        'Já existe uma categoria cadastrada com este nome no estabelecimento.',
        error,
      );
    }
    if (error.message.includes('produto_codigo_unico_por_estabelecimento')) {
      return new AppError(
        'DUPLICATE_PRODUCT_CODE',
        'Código de referência já utilizado neste estabelecimento.',
        error,
      );
    }
    return new AppError('VALIDATION_ERROR', error.message || fallbackMessage, error);
  }
  if (error.code === '22023') {
    if (error.message.toLowerCase().includes('inativa')) {
      return new AppError('INACTIVE_CATEGORY', error.message, error);
    }
    if (error.message.toLowerCase().includes('alterar a unidade')) {
      return new AppError('HISTORICAL_REFERENCE_LOCKED', error.message, error);
    }
    return new AppError('VALIDATION_ERROR', error.message || fallbackMessage, error);
  }
  if (error.code === 'P0002') {
    return new AppError('NOT_FOUND', error.message || 'Registro não encontrado.', error);
  }
  return new AppError('UNKNOWN_ERROR', error.message || fallbackMessage, error);
}

export class SupabaseProductRepository implements IProductRepository {
  constructor(private readonly client: SupabaseClient) {}

  private async ensureAuthenticated(): Promise<void> {
    const { data, error } = await this.client.auth.getUser();
    if (error || !data.user) {
      throw new AppError('UNAUTHENTICATED', 'Sessão autenticada obrigatória.');
    }
  }

  async listarCategorias(): Promise<Categoria[]> {
    await this.ensureAuthenticated();

    const { data, error } = await this.client.rpc('listar_categorias_catalogo');
    if (error) {
      throw mapPostgrestError(error, 'Não foi possível consultar as categorias.');
    }

    const rows = Array.isArray(data) ? (data as CategoriaCatalogoRow[]) : [];
    return rows.map(mapCategoria);
  }

  async criarCategoria(nome: string): Promise<Categoria> {
    await this.ensureAuthenticated();

    const { data, error } = await this.client
      .from('categoria')
      .insert({ nome })
      .select('*')
      .single<CategoriaCatalogoRow>();

    if (error || !data) {
      throw error
        ? mapPostgrestError(error, 'Não foi possível criar a categoria.')
        : new AppError('UNKNOWN_ERROR', 'Não foi possível criar a categoria.');
    }

    return mapCategoria({ ...data, produtos_vinculados: 0 });
  }

  async atualizarCategoria(
    id: string,
    payload: { nome: string; ativa: boolean },
  ): Promise<Categoria> {
    await this.ensureAuthenticated();

    const { data, error } = await this.client
      .from('categoria')
      .update({ nome: payload.nome, ativa: payload.ativa })
      .eq('id', id)
      .select('*')
      .single<CategoriaCatalogoRow>();

    if (error || !data) {
      throw error
        ? mapPostgrestError(error, 'Não foi possível atualizar a categoria.')
        : new AppError('NOT_FOUND', 'Categoria não encontrada.');
    }

    const todas = await this.listarCategorias();
    const encontrada = todas.find((c) => c.id === data.id);
    return encontrada ?? mapCategoria(data);
  }

  async alterarStatusCategoria(id: string, ativa: boolean): Promise<Categoria> {
    await this.ensureAuthenticated();

    const { data, error } = await this.client
      .from('categoria')
      .update({ ativa })
      .eq('id', id)
      .select('*')
      .single<CategoriaCatalogoRow>();

    if (error || !data) {
      throw error
        ? mapPostgrestError(error, 'Não foi possível atualizar a situação da categoria.')
        : new AppError('NOT_FOUND', 'Categoria não encontrada.');
    }

    const todas = await this.listarCategorias();
    const encontrada = todas.find((c) => c.id === data.id);
    return encontrada ?? mapCategoria(data);
  }

  async listarProdutos(): Promise<Produto[]> {
    await this.ensureAuthenticated();

    const { data, error } = await this.client.rpc('listar_produtos_catalogo');
    if (error) {
      throw mapPostgrestError(error, 'Não foi possível consultar os produtos.');
    }

    const rows = Array.isArray(data) ? (data as ProdutoCatalogoRow[]) : [];
    return rows.map(mapProduto);
  }

  async obterProdutoPorId(id: string): Promise<Produto | null> {
    const todos = await this.listarProdutos();
    return todos.find((p) => p.id === id) ?? null;
  }

  async criarProdutoComAbertura(payload: CriarProdutoRepositoryPayload): Promise<Produto> {
    await this.ensureAuthenticated();

    const { data, error } = await this.client
      .rpc('criar_produto_com_abertura', {
        p_nome: payload.nome,
        p_categoria_id: payload.categoriaId,
        p_unidade_medida: payload.unidadeMedida,
        p_preco_venda_atual: payload.precoVendaAtual,
        p_custo_unitario_atual: payload.custoUnitarioAtual,
        p_estoque_minimo: payload.estoqueMinimo,
        p_quantidade_inicial: payload.quantidadeInicial,
        p_observacao_abertura: payload.observacaoAbertura,
      })
      .single<ProdutoCatalogoRow>();

    if (error || !data) {
      throw error
        ? mapPostgrestError(error, 'Não foi possível cadastrar o produto.')
        : new AppError('UNKNOWN_ERROR', 'Não foi possível cadastrar o produto.');
    }

    const completo = await this.obterProdutoPorId(data.id);
    return completo ?? mapProduto({ ...data, tem_historico: payload.quantidadeInicial > 0 });
  }

  async atualizarProduto(id: string, payload: AtualizarProdutoRepositoryPayload): Promise<Produto> {
    await this.ensureAuthenticated();

    const { data, error } = await this.client
      .from('produto')
      .update({
        nome: payload.nome,
        categoria_id: payload.categoriaId,
        unidade_medida: payload.unidadeMedida,
        preco_venda_atual: payload.precoVendaAtual,
        custo_unitario_atual: payload.custoUnitarioAtual,
        estoque_minimo: payload.estoqueMinimo,
        ativo: payload.ativo,
      })
      .eq('id', id)
      .select('*')
      .single<ProdutoCatalogoRow>();

    if (error || !data) {
      throw error
        ? mapPostgrestError(error, 'Não foi possível atualizar o produto.')
        : new AppError('NOT_FOUND', 'Produto não encontrado.');
    }

    const completo = await this.obterProdutoPorId(data.id);
    return completo ?? mapProduto(data);
  }

  async alterarStatusProduto(id: string, ativo: boolean): Promise<Produto> {
    await this.ensureAuthenticated();

    const { data, error } = await this.client
      .from('produto')
      .update({ ativo })
      .eq('id', id)
      .select('*')
      .single<ProdutoCatalogoRow>();

    if (error || !data) {
      throw error
        ? mapPostgrestError(error, 'Não foi possível atualizar a situação do produto.')
        : new AppError('NOT_FOUND', 'Produto não encontrado.');
    }

    const completo = await this.obterProdutoPorId(data.id);
    return completo ?? mapProduto(data);
  }
}
