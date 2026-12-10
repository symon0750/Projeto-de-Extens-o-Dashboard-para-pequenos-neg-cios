import {
  type Categoria,
  type CriarProdutoInput,
  type EditarProdutoInput,
  type FiltroCategorias,
  type FiltroProdutos,
  type Produto,
  type ProdutoOrdenacao,
  UNIDADES_MEDIDA,
  type ValidacaoProdutoOperacao,
  validarQuantidadePorUnidade,
  validarValorMonetario,
} from '@/modules/products/model/product.types';
import type { IProductRepository } from '@/modules/products/service/product.repository';
import { AppError } from '@/shared/types/errors';
import { normalizarEspacos, normalizarNomeCategoria } from '@/shared/utils/format';

function ordenarProdutos(lista: Produto[], ordenacao: ProdutoOrdenacao = 'nome_asc'): Produto[] {
  const copia = [...lista];
  switch (ordenacao) {
    case 'nome_desc':
      return copia.sort((a, b) => b.nome.localeCompare(a.nome, 'pt-BR'));
    case 'preco_asc':
      return copia.sort((a, b) => a.precoVendaAtual - b.precoVendaAtual);
    case 'preco_desc':
      return copia.sort((a, b) => b.precoVendaAtual - a.precoVendaAtual);
    case 'estoque_asc':
      return copia.sort((a, b) => a.estoqueAtual - b.estoqueAtual);
    case 'estoque_desc':
      return copia.sort((a, b) => b.estoqueAtual - a.estoqueAtual);
    case 'codigo_asc':
      return copia.sort((a, b) => a.codigoReferencia.localeCompare(b.codigoReferencia, 'pt-BR'));
    case 'nome_asc':
    default:
      return copia.sort((a, b) => {
        if (a.ativo !== b.ativo) return a.ativo ? -1 : 1;
        return a.nome.localeCompare(b.nome, 'pt-BR');
      });
  }
}

export class ProductService {
  constructor(private readonly productRepository: IProductRepository) {}

  // --------------------------------------------------------------------------
  // Categorias (UC-002)
  // --------------------------------------------------------------------------

  async listarCategorias(filtro: FiltroCategorias = {}): Promise<Categoria[]> {
    const categorias = await this.productRepository.listarCategorias();
    const buscaNorm = normalizarNomeCategoria(filtro.busca ?? '');
    const status = filtro.status ?? 'TODAS';

    return categorias.filter((cat) => {
      if (status === 'ATIVAS' && !cat.ativa) return false;
      if (status === 'INATIVAS' && cat.ativa) return false;
      if (buscaNorm && !cat.nomeNormalizado.includes(buscaNorm)) return false;
      return true;
    });
  }

  async listarCategoriasAtivas(): Promise<Categoria[]> {
    return this.listarCategorias({ status: 'ATIVAS' });
  }

  async criarCategoria(nomeBruto: string): Promise<Categoria> {
    const nome = normalizarEspacos(nomeBruto);
    if (nome.length < 2 || nome.length > 100) {
      throw new AppError(
        'VALIDATION_ERROR',
        'O nome da categoria deve ter entre 2 e 100 caracteres.',
      );
    }

    const normalizado = normalizarNomeCategoria(nome);
    const existentes = await this.productRepository.listarCategorias();
    if (existentes.some((c) => c.nomeNormalizado === normalizado)) {
      throw new AppError(
        'DUPLICATE_CATEGORY',
        'Já existe uma categoria cadastrada com este nome no estabelecimento.',
      );
    }

    return this.productRepository.criarCategoria(nome);
  }

  async atualizarCategoria(
    id: string,
    payload: { nome: string; ativa: boolean },
  ): Promise<Categoria> {
    const nome = normalizarEspacos(payload.nome);
    if (nome.length < 2 || nome.length > 100) {
      throw new AppError(
        'VALIDATION_ERROR',
        'O nome da categoria deve ter entre 2 e 100 caracteres.',
      );
    }

    const normalizado = normalizarNomeCategoria(nome);
    const existentes = await this.productRepository.listarCategorias();
    if (existentes.some((c) => c.id !== id && c.nomeNormalizado === normalizado)) {
      throw new AppError(
        'DUPLICATE_CATEGORY',
        'Já existe outra categoria com este nome no estabelecimento.',
      );
    }

    return this.productRepository.atualizarCategoria(id, {
      nome,
      ativa: payload.ativa,
    });
  }

  async alternarStatusCategoria(id: string, ativa: boolean): Promise<Categoria> {
    return this.productRepository.alterarStatusCategoria(id, ativa);
  }

  // --------------------------------------------------------------------------
  // Produtos (UC-003) e contratos para MOD-002 / MOD-003
  // --------------------------------------------------------------------------

  async listarProdutos(filtro: FiltroProdutos = {}): Promise<Produto[]> {
    const produtos = await this.productRepository.listarProdutos();
    const busca = normalizarEspacos(filtro.busca ?? '').toLowerCase();
    const status = filtro.status ?? 'TODOS';
    const categoriaId = filtro.categoriaId ?? 'TODAS';
    const unidade = filtro.unidade ?? 'TODAS';

    const filtrados = produtos.filter((p) => {
      if (status === 'ATIVOS' && !p.ativo) return false;
      if (status === 'INATIVOS' && p.ativo) return false;
      if (unidade !== 'TODAS' && p.unidadeMedida !== unidade) return false;

      if (categoriaId === 'SEM_CATEGORIA' && p.categoriaId !== null) return false;
      if (
        categoriaId !== 'TODAS' &&
        categoriaId !== 'SEM_CATEGORIA' &&
        p.categoriaId !== categoriaId
      ) {
        return false;
      }

      if (busca) {
        const matchNome = p.nome.toLowerCase().includes(busca);
        const matchCodigo = p.codigoReferencia.toLowerCase().includes(busca);
        const matchCategoria = (p.categoriaNome ?? '').toLowerCase().includes(busca);
        if (!matchNome && !matchCodigo && !matchCategoria) return false;
      }

      return true;
    });

    return ordenarProdutos(filtrados, filtro.ordenacao ?? 'nome_asc');
  }

  async listarProdutosAtivos(): Promise<Produto[]> {
    return this.listarProdutos({ status: 'ATIVOS', ordenacao: 'nome_asc' });
  }

  async obterProdutoPorId(id: string): Promise<Produto | null> {
    if (!id.trim()) {
      return null;
    }
    return this.productRepository.obterProdutoPorId(id);
  }

  /**
   * Contrato compartilhado com MOD-002 (Estoque) e MOD-003 (Vendas) para validar
   * existência, situação ativa e compatibilidade de quantidade com a unidade do produto.
   */
  async validarProdutoParaOperacao(
    produtoId: string,
    operacao: 'VENDA' | 'ESTOQUE',
    quantidade?: number,
  ): Promise<ValidacaoProdutoOperacao> {
    const produto = await this.obterProdutoPorId(produtoId);
    if (!produto) {
      return {
        valido: false,
        produto: null,
        motivo: 'Produto não encontrado no estabelecimento autenticado.',
      };
    }

    if (!produto.ativo) {
      return {
        valido: false,
        produto,
        motivo:
          operacao === 'VENDA'
            ? 'Produto inativo não pode ser selecionado em novas vendas.'
            : 'Produto inativo não pode receber novas movimentações operacionais.',
      };
    }

    if (quantidade !== undefined) {
      const erroQtd = validarQuantidadePorUnidade(quantidade, produto.unidadeMedida, false);
      if (erroQtd) {
        return { valido: false, produto, motivo: erroQtd };
      }
    }

    return { valido: true, produto };
  }

  async criarProduto(input: CriarProdutoInput): Promise<Produto> {
    const nome = normalizarEspacos(input.nome);
    if (nome.length < 2 || nome.length > 120) {
      throw new AppError(
        'VALIDATION_ERROR',
        'O nome do produto deve ter entre 2 e 120 caracteres.',
      );
    }

    if (!UNIDADES_MEDIDA.includes(input.unidadeMedida)) {
      throw new AppError('VALIDATION_ERROR', 'Unidade de medida não suportada.');
    }

    const erroPreco = validarValorMonetario(input.precoVendaAtual, 'preço de venda');
    if (erroPreco) {
      throw new AppError('VALIDATION_ERROR', erroPreco);
    }

    if (input.custoUnitarioAtual !== null) {
      const erroCusto = validarValorMonetario(input.custoUnitarioAtual, 'custo unitário');
      if (erroCusto) {
        throw new AppError('VALIDATION_ERROR', erroCusto);
      }
    }

    const erroEstMin = validarQuantidadePorUnidade(input.estoqueMinimo, input.unidadeMedida, true);
    if (erroEstMin) {
      throw new AppError('VALIDATION_ERROR', `Estoque mínimo inválido: ${erroEstMin}`);
    }

    const erroQtdInicial = validarQuantidadePorUnidade(
      input.quantidadeInicial,
      input.unidadeMedida,
      true,
    );
    if (erroQtdInicial) {
      throw new AppError('VALIDATION_ERROR', `Quantidade inicial inválida: ${erroQtdInicial}`);
    }

    if (input.categoriaId) {
      const categorias = await this.productRepository.listarCategorias();
      const cat = categorias.find((c) => c.id === input.categoriaId);
      if (!cat) {
        throw new AppError('NOT_FOUND', 'Categoria selecionada não encontrada.');
      }
      if (!cat.ativa) {
        throw new AppError(
          'INACTIVE_CATEGORY',
          'Categoria inativa não pode ser selecionada para novos produtos.',
        );
      }
    }

    return this.productRepository.criarProdutoComAbertura({
      nome,
      categoriaId: input.categoriaId || null,
      unidadeMedida: input.unidadeMedida,
      precoVendaAtual: input.precoVendaAtual,
      custoUnitarioAtual: input.custoUnitarioAtual,
      estoqueMinimo: input.estoqueMinimo,
      quantidadeInicial: input.quantidadeInicial,
      observacaoAbertura: input.observacaoAbertura?.trim() || null,
    });
  }

  async atualizarProduto(id: string, input: EditarProdutoInput): Promise<Produto> {
    const atual = await this.productRepository.obterProdutoPorId(id);
    if (!atual) {
      throw new AppError('NOT_FOUND', 'Produto não encontrado no estabelecimento.');
    }

    const nome = normalizarEspacos(input.nome);
    if (nome.length < 2 || nome.length > 120) {
      throw new AppError(
        'VALIDATION_ERROR',
        'O nome do produto deve ter entre 2 e 120 caracteres.',
      );
    }

    if (!UNIDADES_MEDIDA.includes(input.unidadeMedida)) {
      throw new AppError('VALIDATION_ERROR', 'Unidade de medida não suportada.');
    }

    if (atual.temHistorico && input.unidadeMedida !== atual.unidadeMedida) {
      throw new AppError(
        'HISTORICAL_REFERENCE_LOCKED',
        'Não é permitido alterar a unidade de medida após existirem movimentações ou vendas associadas. Desative este produto e cadastre outro com a unidade correta.',
      );
    }

    const erroPreco = validarValorMonetario(input.precoVendaAtual, 'preço de venda');
    if (erroPreco) {
      throw new AppError('VALIDATION_ERROR', erroPreco);
    }

    if (input.custoUnitarioAtual !== null) {
      const erroCusto = validarValorMonetario(input.custoUnitarioAtual, 'custo unitário');
      if (erroCusto) {
        throw new AppError('VALIDATION_ERROR', erroCusto);
      }
    }

    const erroEstMin = validarQuantidadePorUnidade(input.estoqueMinimo, input.unidadeMedida, true);
    if (erroEstMin) {
      throw new AppError('VALIDATION_ERROR', `Estoque mínimo inválido: ${erroEstMin}`);
    }

    if (input.categoriaId && input.categoriaId !== atual.categoriaId) {
      const categorias = await this.productRepository.listarCategorias();
      const cat = categorias.find((c) => c.id === input.categoriaId);
      if (!cat) {
        throw new AppError('NOT_FOUND', 'Categoria selecionada não encontrada.');
      }
      if (!cat.ativa) {
        throw new AppError(
          'INACTIVE_CATEGORY',
          'Categoria inativa não pode ser atribuída ao produto.',
        );
      }
    }

    return this.productRepository.atualizarProduto(id, {
      nome,
      categoriaId: input.categoriaId || null,
      unidadeMedida: input.unidadeMedida,
      precoVendaAtual: input.precoVendaAtual,
      custoUnitarioAtual: input.custoUnitarioAtual,
      estoqueMinimo: input.estoqueMinimo,
      ativo: input.ativo,
    });
  }

  async alternarStatusProduto(id: string, ativo: boolean): Promise<Produto> {
    const atual = await this.productRepository.obterProdutoPorId(id);
    if (!atual) {
      throw new AppError('NOT_FOUND', 'Produto não encontrado no estabelecimento.');
    }
    return this.productRepository.alterarStatusProduto(id, ativo);
  }
}
