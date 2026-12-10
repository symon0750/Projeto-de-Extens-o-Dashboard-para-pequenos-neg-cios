import { beforeEach, describe, expect, it } from 'vitest';
import type { Categoria, Produto } from '@/modules/products/model/product.types';
import type {
  AtualizarProdutoRepositoryPayload,
  CriarProdutoRepositoryPayload,
  IProductRepository,
} from '@/modules/products/service/product.repository';
import { ProductService } from '@/modules/products/service/product.service';
import { isAppError } from '@/shared/types/errors';
import { normalizarNomeCategoria } from '@/shared/utils/format';

class MemoryProductRepository implements IProductRepository {
  public categories: Categoria[] = [];
  public products: Produto[] = [];
  private seq = 0;

  async listarCategorias(): Promise<Categoria[]> {
    return this.categories.map((cat) => ({
      ...cat,
      produtosVinculados: this.products.filter((p) => p.categoriaId === cat.id).length,
    }));
  }

  async criarCategoria(nome: string): Promise<Categoria> {
    const cat: Categoria = {
      id: `cat-${this.categories.length + 1}`,
      estabelecimentoId: 'est-1',
      nome,
      nomeNormalizado: normalizarNomeCategoria(nome),
      ativa: true,
      produtosVinculados: 0,
      criadoEm: '2026-01-01T10:00:00Z',
      atualizadoEm: '2026-01-01T10:00:00Z',
    };
    this.categories.push(cat);
    return cat;
  }

  async atualizarCategoria(
    id: string,
    payload: { nome: string; ativa: boolean },
  ): Promise<Categoria> {
    const idx = this.categories.findIndex((c) => c.id === id);
    if (idx < 0) throw new Error('Categoria não encontrada');
    const updated: Categoria = {
      ...this.categories[idx],
      nome: payload.nome,
      nomeNormalizado: normalizarNomeCategoria(payload.nome),
      ativa: payload.ativa,
    };
    this.categories[idx] = updated;
    return updated;
  }

  async alterarStatusCategoria(id: string, ativa: boolean): Promise<Categoria> {
    const idx = this.categories.findIndex((c) => c.id === id);
    if (idx < 0) throw new Error('Categoria não encontrada');
    this.categories[idx] = { ...this.categories[idx], ativa };
    return this.categories[idx];
  }

  async listarProdutos(): Promise<Produto[]> {
    return this.products.map((p) => {
      const cat = this.categories.find((c) => c.id === p.categoriaId);
      return {
        ...p,
        categoriaNome: cat?.nome ?? null,
        categoriaAtiva: cat?.ativa ?? null,
      };
    });
  }

  async obterProdutoPorId(id: string): Promise<Produto | null> {
    const todos = await this.listarProdutos();
    return todos.find((p) => p.id === id) ?? null;
  }

  async criarProdutoComAbertura(payload: CriarProdutoRepositoryPayload): Promise<Produto> {
    this.seq += 1;
    const prod: Produto = {
      id: `prod-${this.seq}`,
      estabelecimentoId: 'est-1',
      categoriaId: payload.categoriaId,
      categoriaNome: null,
      categoriaAtiva: null,
      codigoReferencia: `PRD-${String(this.seq).padStart(4, '0')}`,
      nome: payload.nome,
      unidadeMedida: payload.unidadeMedida,
      precoVendaAtual: payload.precoVendaAtual,
      custoUnitarioAtual: payload.custoUnitarioAtual,
      estoqueAtual: payload.quantidadeInicial,
      estoqueMinimo: payload.estoqueMinimo,
      ativo: true,
      temHistorico: payload.quantidadeInicial > 0,
      criadoEm: '2026-01-01T10:00:00Z',
      atualizadoEm: '2026-01-01T10:00:00Z',
    };
    this.products.push(prod);
    return (await this.obterProdutoPorId(prod.id))!;
  }

  async atualizarProduto(id: string, payload: AtualizarProdutoRepositoryPayload): Promise<Produto> {
    const idx = this.products.findIndex((p) => p.id === id);
    if (idx < 0) throw new Error('Produto não encontrado');
    this.products[idx] = {
      ...this.products[idx],
      nome: payload.nome,
      categoriaId: payload.categoriaId,
      unidadeMedida: payload.unidadeMedida,
      precoVendaAtual: payload.precoVendaAtual,
      custoUnitarioAtual: payload.custoUnitarioAtual,
      estoqueMinimo: payload.estoqueMinimo,
      ativo: payload.ativo,
    };
    return (await this.obterProdutoPorId(id))!;
  }

  async alterarStatusProduto(id: string, ativo: boolean): Promise<Produto> {
    const idx = this.products.findIndex((p) => p.id === id);
    if (idx < 0) throw new Error('Produto não encontrado');
    this.products[idx] = { ...this.products[idx], ativo };
    return (await this.obterProdutoPorId(id))!;
  }
}

describe('ProductService (MOD-001)', () => {
  let repo: MemoryProductRepository;
  let service: ProductService;

  beforeEach(() => {
    repo = new MemoryProductRepository();
    service = new ProductService(repo);
  });

  it('bloqueia categorias duplicadas por caixa ou espaços extras', async () => {
    await service.criarCategoria('  Bebidas  ');

    await expect(service.criarCategoria('BEBIDAS')).rejects.toMatchObject({
      code: 'DUPLICATE_CATEGORY',
    });
    await expect(service.criarCategoria('bebidas   ')).rejects.toMatchObject({
      code: 'DUPLICATE_CATEGORY',
    });
  });

  it('impede seleção de categoria inativa ao criar novo produto, mantendo vínculo de produtos existentes', async () => {
    const cat = await service.criarCategoria('Padaria');
    const prod = await service.criarProduto({
      nome: 'Pão Integral',
      categoriaId: cat.id,
      unidadeMedida: 'un',
      precoVendaAtual: 8.5,
      custoUnitarioAtual: null,
      estoqueMinimo: 5,
      quantidadeInicial: 0,
    });

    await service.alternarStatusCategoria(cat.id, false);
    const recarregado = await service.obterProdutoPorId(prod.id);
    expect(recarregado?.categoriaId).toBe(cat.id);
    expect(recarregado?.categoriaAtiva).toBe(false);

    await expect(
      service.criarProduto({
        nome: 'Bolo Simples',
        categoriaId: cat.id,
        unidadeMedida: 'un',
        precoVendaAtual: 15,
        custoUnitarioAtual: null,
        estoqueMinimo: 1,
        quantidadeInicial: 0,
      }),
    ).rejects.toMatchObject({ code: 'INACTIVE_CATEGORY' });
  });

  it('bloqueia mudança de unidade após histórico e valida produto para consumo em MOD-002/MOD-003', async () => {
    const prod = await service.criarProduto({
      nome: 'Açúcar Cristal',
      categoriaId: null,
      unidadeMedida: 'kg',
      precoVendaAtual: 5.8,
      custoUnitarioAtual: 3.4,
      estoqueMinimo: 10,
      quantidadeInicial: 25,
    });

    expect(prod.temHistorico).toBe(true);

    let erroCapturado: unknown;
    try {
      await service.atualizarProduto(prod.id, {
        nome: prod.nome,
        categoriaId: prod.categoriaId,
        unidadeMedida: 'g',
        precoVendaAtual: 5.8,
        custoUnitarioAtual: 3.4,
        estoqueMinimo: 10,
        ativo: true,
      });
    } catch (e) {
      erroCapturado = e;
    }
    expect(isAppError(erroCapturado) && erroCapturado.code).toBe('HISTORICAL_REFERENCE_LOCKED');

    const checkAtivo = await service.validarProdutoParaOperacao(prod.id, 'VENDA', 1.5);
    expect(checkAtivo.valido).toBe(true);

    await service.alternarStatusProduto(prod.id, false);
    const checkInativo = await service.validarProdutoParaOperacao(prod.id, 'VENDA', 1.5);
    expect(checkInativo.valido).toBe(false);
  });
});
