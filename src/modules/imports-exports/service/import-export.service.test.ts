import { describe, expect, it, vi } from 'vitest';
import * as XLSX from 'xlsx';
import { MOD004_VERSAO_MODELO } from '@/modules/imports-exports/model/import-export.types';
import type { IImportExportRepository } from '@/modules/imports-exports/service/import-export.repository';
import {
  ImportExportService,
  type ArquivoEntradaPlanilha,
} from '@/modules/imports-exports/service/import-export.service';
import type { SaldoProdutoEstoque } from '@/modules/inventory/model/inventory.types';
import type { IInventoryRepository } from '@/modules/inventory/service/inventory.repository';
import type { Categoria, Produto } from '@/modules/products/model/product.types';
import type { IProductRepository } from '@/modules/products/service/product.repository';
import { AppError } from '@/shared/types/errors';

function arquivoXlsx(nome: string, abas: Record<string, unknown[][]>): ArquivoEntradaPlanilha {
  const wb = XLSX.utils.book_new();
  for (const [aba, rows] of Object.entries(abas)) {
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), aba);
  }
  const bytes = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
  return {
    name: nome,
    arrayBuffer: async () => bytes,
  };
}

function createMockRepos(params?: {
  categorias?: Categoria[];
  produtos?: Produto[];
  saldos?: SaldoProdutoEstoque[];
  vendasExistentes?: Awaited<ReturnType<IImportExportRepository['exportarVendasEstruturadas']>>;
}) {
  const importExportRepo: IImportExportRepository = {
    listarLotes: vi.fn().mockResolvedValue([]),
    exportarVendasEstruturadas: vi.fn().mockResolvedValue(params?.vendasExistentes ?? []),
    importarCatalogoLote: vi.fn(),
    importarVendasHistoricasLote: vi.fn(),
    importarPosicaoEstoqueLote: vi.fn(),
  };
  const productRepo: IProductRepository = {
    listarCategorias: vi.fn().mockResolvedValue(params?.categorias ?? []),
    criarCategoria: vi.fn(),
    atualizarCategoria: vi.fn(),
    alterarStatusCategoria: vi.fn(),
    listarProdutos: vi.fn().mockResolvedValue(params?.produtos ?? []),
    obterProdutoPorId: vi.fn(),
    criarProdutoComAbertura: vi.fn(),
    atualizarProduto: vi.fn(),
    alterarStatusProduto: vi.fn(),
  };
  const inventoryRepo: IInventoryRepository = {
    listarSaldos: vi.fn().mockResolvedValue(params?.saldos ?? []),
    listarMovimentacoes: vi.fn().mockResolvedValue([]),
    registrarMovimentacaoManual: vi.fn(),
    verificarDisponibilidadeParaVenda: vi.fn(),
  };

  return {
    importExportRepo,
    productRepo,
    inventoryRepo,
    service: new ImportExportService(importExportRepo, productRepo, inventoryRepo),
  };
}

describe('ImportExportService (regras de negócio, prévia e exportação)', () => {
  it('classifica categoria normalizada reutilizada, produto novo, duplicado idêntico e conflito de produto na prévia do catálogo', async () => {
    const categorias: Categoria[] = [
      {
        id: 'cat-1',
        estabelecimentoId: 'est-1',
        nome: 'Bebidas',
        nomeNormalizado: 'bebidas',
        ativa: true,
        produtosVinculados: 1,
        criadoEm: '2026-01-01T00:00:00Z',
        atualizadoEm: '2026-01-01T00:00:00Z',
      },
    ];
    const produtos: Produto[] = [
      {
        id: 'prod-1',
        estabelecimentoId: 'est-1',
        categoriaId: 'cat-1',
        categoriaNome: 'Bebidas',
        categoriaAtiva: true,
        codigoReferencia: 'PRD-0001',
        nome: 'Suco Natural 1L',
        unidadeMedida: 'un',
        precoVendaAtual: 12.0,
        custoUnitarioAtual: 7.0,
        estoqueAtual: 10,
        estoqueMinimo: 2,
        ativo: true,
        temHistorico: true,
        criadoEm: '2026-01-01T00:00:00Z',
        atualizadoEm: '2026-01-01T00:00:00Z',
      },
    ];

    const { service } = createMockRepos({ categorias, produtos });

    // Caso 1: reutiliza categoria + produto idêntico + produto novo -> podeConfirmar = true
    const okArquivo = arquivoXlsx('catalogo_ok.xlsx', {
      INSTRUCOES: [
        ['tipo_modelo', 'CATALOGO'],
        ['versao_modelo', MOD004_VERSAO_MODELO],
      ],
      CATEGORIAS: [
        ['nome', 'ativa'],
        ['  BEBIDAS  ', 'SIM'],
      ],
      PRODUTOS: [
        [
          'codigo_referencia',
          'nome',
          'categoria_nome',
          'unidade_medida',
          'preco_venda_atual',
          'custo_unitario_atual',
          'estoque_minimo',
          'ativo',
        ],
        ['PRD-0001', 'Suco Natural 1L', 'bebidas', 'un', 12, 7, 2, 'SIM'],
        ['PRD-0002', 'Água com Gás 500ml', 'Bebidas', 'un', 4.5, 1.8, 5, 'SIM'],
      ],
    });

    const previaOk = await service.previsualizarArquivo({
      arquivo: okArquivo,
      tipoEsperado: 'CATALOGO',
    });
    expect(previaOk.podeConfirmar).toBe(true);
    expect(previaOk.totais.novos).toBe(1);
    expect(previaOk.totais.duplicados).toBe(2);
    expect(previaOk.totais.avisos).toBe(1);

    // Caso 2: conflito em PRD-0001 (preço alterado) -> bloqueia confirmação
    const conflitoArquivo = arquivoXlsx('catalogo_conflito.xlsx', {
      INSTRUCOES: [
        ['tipo_modelo', 'CATALOGO'],
        ['versao_modelo', MOD004_VERSAO_MODELO],
      ],
      CATEGORIAS: [['nome', 'ativa']],
      PRODUTOS: [
        [
          'codigo_referencia',
          'nome',
          'categoria_nome',
          'unidade_medida',
          'preco_venda_atual',
          'custo_unitario_atual',
          'estoque_minimo',
          'ativo',
        ],
        ['PRD-0001', 'Suco Natural 1L', 'bebidas', 'un', 15.0, 7, 2, 'SIM'],
      ],
    });

    const previaConflito = await service.previsualizarArquivo({
      arquivo: conflitoArquivo,
      tipoEsperado: 'CATALOGO',
    });
    expect(previaConflito.podeConfirmar).toBe(false);
    expect(previaConflito.totais.erros).toBe(1);
    expect(previaConflito.ocorrencias[0].codigo).toBe('PRODUCT_CONFLICT');
    await expect(service.confirmarImportacao(previaConflito)).rejects.toBeInstanceOf(AppError);
  });

  it('valida período coberto, venda multi-item, produto inativo histórico e conflito de venda existente', async () => {
    const produtos: Produto[] = [
      {
        id: 'p1',
        estabelecimentoId: 'e1',
        categoriaId: null,
        categoriaNome: null,
        categoriaAtiva: null,
        codigoReferencia: 'PRD-1',
        nome: 'Item Ativo',
        unidadeMedida: 'un',
        precoVendaAtual: 10,
        custoUnitarioAtual: 5,
        estoqueAtual: 0,
        estoqueMinimo: 1,
        ativo: true,
        temHistorico: false,
        criadoEm: '2026-01-01T00:00:00Z',
        atualizadoEm: '2026-01-01T00:00:00Z',
      },
      {
        id: 'p2',
        estabelecimentoId: 'e1',
        categoriaId: null,
        categoriaNome: null,
        categoriaAtiva: null,
        codigoReferencia: 'PRD-INAT',
        nome: 'Item Desativado',
        unidadeMedida: 'kg',
        precoVendaAtual: 20,
        custoUnitarioAtual: 10,
        estoqueAtual: 0,
        estoqueMinimo: 1,
        ativo: false,
        temHistorico: true,
        criadoEm: '2026-01-01T00:00:00Z',
        atualizadoEm: '2026-01-01T00:00:00Z',
      },
    ];

    const { service } = createMockRepos({
      produtos,
      vendasExistentes: [
        {
          codigoVendaExterno: 'V-EXISTE',
          dataHora: '2025-10-05T13:00:00Z',
          situacao: 'COMPLETED',
          canceladaEm: null,
          motivoCancelamento: null,
          codigoItemExterno: 'IT-1',
          produtoCodigoReferencia: 'PRD-1',
          quantidade: 1,
          precoUnitarioPraticado: 10,
          descontoTotal: 0,
          custoUnitarioNoMomento: 5,
        },
      ],
    });

    const arquivo = arquivoXlsx('vendas_ok.xlsx', {
      INSTRUCOES: [
        ['tipo_modelo', 'VENDAS_HISTORICAS'],
        ['versao_modelo', MOD004_VERSAO_MODELO],
      ],
      VENDAS: [
        [
          'codigo_venda_externo',
          'data_hora',
          'situacao',
          'cancelada_em',
          'motivo_cancelamento',
          'codigo_item_externo',
          'produto_codigo_referencia',
          'quantidade',
          'preco_unitario_praticado',
          'desconto_total',
          'custo_unitario_no_momento',
        ],
        ['V-EXISTE', '2025-10-05T13:00:00Z', 'COMPLETED', '', '', 'IT-1', 'PRD-1', 1, 10, 0, 5],
        ['V-NOVA', '2025-10-06 14:00:00', 'COMPLETED', '', '', 'IT-1', 'PRD-1', 2, 10, 0, 5],
        ['V-NOVA', '2025-10-06 14:00:00', 'COMPLETED', '', '', 'IT-2', 'PRD-INAT', 0.5, 20, 1, 10],
      ],
    });

    // Fora do período declarado -> erro
    const foraPeriodo = await service.previsualizarArquivo({
      arquivo,
      tipoEsperado: 'VENDAS_HISTORICAS',
      periodoVendas: {
        periodoInicio: '2025-10-10',
        periodoFim: '2025-10-20',
        historicoCompleto: true,
      },
    });
    expect(foraPeriodo.podeConfirmar).toBe(false);
    expect(foraPeriodo.ocorrencias.some((o) => o.codigo === 'SALE_OUTSIDE_PERIOD')).toBe(true);

    // Dentro do período -> 1 venda duplicada (V-EXISTE), 1 venda nova multi-item (V-NOVA), 1 aviso por produto inativo
    const dentroPeriodo = await service.previsualizarArquivo({
      arquivo,
      tipoEsperado: 'VENDAS_HISTORICAS',
      periodoVendas: {
        periodoInicio: '2025-10-01',
        periodoFim: '2025-10-31',
        historicoCompleto: true,
      },
    });
    expect(dentroPeriodo.podeConfirmar).toBe(true);
    expect(dentroPeriodo.totais.novos).toBe(1);
    expect(dentroPeriodo.totais.duplicados).toBe(1);
    expect(dentroPeriodo.totais.avisos).toBe(1);
  });

  it('classifica OPENING, saldo zero sem movimento, no-op idêntico e divergência com histórico em POSICAO_ESTOQUE', async () => {
    const saldos: SaldoProdutoEstoque[] = [
      {
        produtoId: 'p1',
        estabelecimentoId: 'e1',
        categoriaId: null,
        categoriaNome: null,
        codigoReferencia: 'PRD-SEM-HIST',
        nome: 'Novo Sem Mov',
        unidadeMedida: 'un',
        precoVendaAtual: 10,
        custoUnitarioAtual: 5,
        estoqueAtual: 0,
        estoqueMinimo: 2,
        ativo: true,
        situacaoEstoque: 'SEM_ESTOQUE',
        totalMovimentacoes: 0,
        somaMovimentacoes: 0,
        ultimaMovimentacaoEm: null,
      },
      {
        produtoId: 'p2',
        estabelecimentoId: 'e1',
        categoriaId: null,
        categoriaNome: null,
        codigoReferencia: 'PRD-ZERO',
        nome: 'Zero Sem Mov',
        unidadeMedida: 'un',
        precoVendaAtual: 10,
        custoUnitarioAtual: 5,
        estoqueAtual: 0,
        estoqueMinimo: 2,
        ativo: true,
        situacaoEstoque: 'SEM_ESTOQUE',
        totalMovimentacoes: 0,
        somaMovimentacoes: 0,
        ultimaMovimentacaoEm: null,
      },
      {
        produtoId: 'p3',
        estabelecimentoId: 'e1',
        categoriaId: null,
        categoriaNome: null,
        codigoReferencia: 'PRD-COM-HIST',
        nome: 'Com Histórico',
        unidadeMedida: 'kg',
        precoVendaAtual: 20,
        custoUnitarioAtual: 10,
        estoqueAtual: 8.5,
        estoqueMinimo: 1,
        ativo: true,
        situacaoEstoque: 'NORMAL',
        totalMovimentacoes: 2,
        somaMovimentacoes: 8.5,
        ultimaMovimentacaoEm: '2026-01-01T10:00:00Z',
      },
    ];

    const { service } = createMockRepos({ saldos });

    const okEst = arquivoXlsx('estoque_ok.xlsx', {
      INSTRUCOES: [
        ['tipo_modelo', 'POSICAO_ESTOQUE'],
        ['versao_modelo', MOD004_VERSAO_MODELO],
      ],
      ESTOQUE: [
        ['codigo_referencia', 'produto_nome', 'unidade_medida', 'quantidade_atual', 'observacao'],
        ['PRD-SEM-HIST', 'Novo Sem Mov', 'un', 15, 'Abertura'],
        ['PRD-ZERO', 'Zero Sem Mov', 'un', 0, 'Sem estoque'],
        ['PRD-COM-HIST', 'Com Histórico', 'kg', 8.5, 'Conferência idêntica'],
      ],
    });

    const previaOk = await service.previsualizarArquivo({
      arquivo: okEst,
      tipoEsperado: 'POSICAO_ESTOQUE',
    });
    expect(previaOk.podeConfirmar).toBe(true);
    expect(previaOk.totais).toMatchObject({
      novos: 1,
      duplicados: 1,
      semMovimentoZero: 1,
      erros: 0,
    });

    const conflitoEst = arquivoXlsx('estoque_conflito.xlsx', {
      INSTRUCOES: [
        ['tipo_modelo', 'POSICAO_ESTOQUE'],
        ['versao_modelo', MOD004_VERSAO_MODELO],
      ],
      ESTOQUE: [
        ['codigo_referencia', 'produto_nome', 'unidade_medida', 'quantidade_atual', 'observacao'],
        ['PRD-COM-HIST', 'Com Histórico', 'kg', 9.0, 'Tentando sobrescrever'],
      ],
    });
    const previaConflito = await service.previsualizarArquivo({
      arquivo: conflitoEst,
      tipoEsperado: 'POSICAO_ESTOQUE',
    });
    expect(previaConflito.podeConfirmar).toBe(false);
    expect(previaConflito.ocorrencias[0].codigo).toBe('STOCK_HISTORY_CONFLICT');
  });

  it('bloqueia exportação estruturada quando não há registros do tipo solicitado', async () => {
    const { service } = createMockRepos();
    await expect(service.exportarDadosEstruturados('CATALOGO')).rejects.toMatchObject({
      code: 'EMPTY_EXPORT',
    });
    await expect(service.exportarDadosEstruturados('VENDAS_HISTORICAS')).rejects.toMatchObject({
      code: 'EMPTY_EXPORT',
    });
    await expect(service.exportarDadosEstruturados('POSICAO_ESTOQUE')).rejects.toMatchObject({
      code: 'EMPTY_EXPORT',
    });
  });
});
