import { describe, expect, it, vi } from 'vitest';
import type { IInventoryRepository } from '@/modules/inventory/service/inventory.repository';
import type { Venda, VendaDetalhada } from '@/modules/sales/model/sales.types';
import type { ISalesRepository } from '@/modules/sales/service/sales.repository';
import { SalesService } from '@/modules/sales/service/sales.service';
import { AppError } from '@/shared/types/errors';

function createMocks() {
  const saldos = [
    {
      produtoId: 'prod-1',
      estabelecimentoId: 'est-1',
      categoriaId: null,
      categoriaNome: null,
      codigoReferencia: 'PRD-0001',
      nome: 'Café 500g',
      unidadeMedida: 'un' as const,
      precoVendaAtual: 15,
      custoUnitarioAtual: 9,
      estoqueAtual: 5,
      estoqueMinimo: 2,
      ativo: true,
      situacaoEstoque: 'NORMAL' as const,
      totalMovimentacoes: 1,
      somaMovimentacoes: 5,
      ultimaMovimentacaoEm: null,
    },
    {
      produtoId: 'prod-inativo',
      estabelecimentoId: 'est-1',
      categoriaId: null,
      categoriaNome: null,
      codigoReferencia: 'PRD-0002',
      nome: 'Inativo',
      unidadeMedida: 'un' as const,
      precoVendaAtual: 10,
      custoUnitarioAtual: null,
      estoqueAtual: 4,
      estoqueMinimo: 0,
      ativo: false,
      situacaoEstoque: 'INATIVO' as const,
      totalMovimentacoes: 1,
      somaMovimentacoes: 4,
      ultimaMovimentacaoEm: null,
    },
  ];

  const invRepo: IInventoryRepository = {
    listarSaldos: vi.fn(async () => saldos),
    listarMovimentacoes: vi.fn(async () => []),
    registrarMovimentacaoManual: vi.fn(),
    verificarDisponibilidadeParaVenda: vi.fn(async (produtoId, qtd) => {
      const p = saldos.find((s) => s.produtoId === produtoId);
      if (!p || !p.ativo || p.estoqueAtual < qtd) {
        return {
          disponivel: false,
          produtoId,
          ativo: Boolean(p?.ativo),
          unidadeMedida: p?.unidadeMedida ?? 'un',
          estoqueAtual: p?.estoqueAtual ?? 0,
          motivo: 'Saldo insuficiente em estoque.',
        };
      }
      return {
        disponivel: true,
        produtoId,
        ativo: p.ativo,
        unidadeMedida: p.unidadeMedida,
        estoqueAtual: p.estoqueAtual,
      };
    }),
  };

  const detalhePadrao: VendaDetalhada = {
    venda: {
      id: 'venda-1',
      estabelecimentoId: 'est-1',
      loteImportacaoId: null,
      codigoExterno: null,
      idempotencyKey: 'key-1',
      dataHora: '2026-11-10T12:00:00Z',
      origem: 'MANUAL',
      situacao: 'COMPLETED',
      valorTotal: 30,
      canceladaEm: null,
      motivoCancelamento: null,
      criadoEm: '2026-11-10T12:00:00Z',
      atualizadoEm: '2026-11-10T12:00:00Z',
      quantidadeItens: 1,
      produtosResumo: 'Café 500g',
    },
    itens: [
      {
        id: 'item-1',
        estabelecimentoId: 'est-1',
        vendaId: 'venda-1',
        produtoId: 'prod-1',
        produtoNome: 'Café 500g',
        produtoCodigoReferencia: 'PRD-0001',
        produtoUnidadeMedida: 'un',
        produtoAtivo: true,
        codigoItemExterno: null,
        quantidade: 2,
        precoUnitarioPraticado: 15,
        descontoTotal: 0,
        custoUnitarioNoMomento: 9,
        subtotal: 30,
        destinoCancelamento: null,
        criadoEm: '2026-11-10T12:00:00Z',
      },
    ],
  };

  const salesRepo: ISalesRepository = {
    listarVendas: vi.fn(async () => [detalhePadrao.venda]),
    obterDetalheVenda: vi.fn(async (id) => (id === 'venda-1' ? detalhePadrao : null)),
    listarItensVenda: vi.fn(async () => detalhePadrao.itens),
    registrarVendaManual: vi.fn(async (payload): Promise<Venda> => ({
      ...detalhePadrao.venda,
      idempotencyKey: payload.idempotencyKey,
    })),
    cancelarVenda: vi.fn(async (): Promise<Venda> => ({
      ...detalhePadrao.venda,
      situacao: 'CANCELLED',
      motivoCancelamento: 'Desistência',
      canceladaEm: '2026-11-10T13:00:00Z',
    })),
  };

  return {
    invRepo,
    salesRepo,
    detalhePadrao,
    service: new SalesService(salesRepo, invRepo),
  };
}

describe('SalesService — consolidação, disponibilidade e cancelamento integral', () => {
  it('consolida produto repetido e verifica disponibilidade antes de persistir venda', async () => {
    const { service, salesRepo, invRepo } = createMocks();

    await service.registrarVendaManual({
      idempotencyKey: 'idem-123',
      itens: [
        { produtoId: 'prod-1', quantidade: 2, precoUnitarioPraticado: 15, descontoTotal: 1 },
        { produtoId: 'prod-1', quantidade: 1, precoUnitarioPraticado: 15, descontoTotal: 0.5 },
      ],
    });

    expect(invRepo.verificarDisponibilidadeParaVenda).toHaveBeenCalledWith('prod-1', 3);
    expect(salesRepo.registrarVendaManual).toHaveBeenCalledWith({
      idempotencyKey: 'idem-123',
      itens: [
        {
          produtoId: 'prod-1',
          quantidade: 3,
          precoUnitarioPraticado: 15,
          descontoTotal: 1.5,
        },
      ],
    });
  });

  it('bloqueia venda quando estoque é insuficiente ou produto está inativo sem chamar persistência', async () => {
    const { service, salesRepo } = createMocks();

    await expect(
      service.registrarVendaManual({
        itens: [
          { produtoId: 'prod-1', quantidade: 9, precoUnitarioPraticado: 15, descontoTotal: 0 },
        ],
      }),
    ).rejects.toMatchObject<Partial<AppError>>({ code: 'INSUFFICIENT_STOCK' });

    await expect(
      service.registrarVendaManual({
        itens: [
          {
            produtoId: 'prod-inativo',
            quantidade: 1,
            precoUnitarioPraticado: 10,
            descontoTotal: 0,
          },
        ],
      }),
    ).rejects.toMatchObject<Partial<AppError>>({ code: 'INACTIVE_PRODUCT' });

    expect(salesRepo.registrarVendaManual).not.toHaveBeenCalled();
  });

  it('valida integridade do cancelamento e impede cancelar venda já cancelada ou período invertido', async () => {
    const { service, detalhePadrao } = createMocks();

    await expect(
      service.listarVendas({ dataInicio: '2026-11-10', dataFim: '2026-11-01' }),
    ).rejects.toMatchObject<Partial<AppError>>({ code: 'VALIDATION_ERROR' });

    await expect(
      service.cancelarVenda({
        vendaId: 'venda-1',
        motivo: 'OK',
        destinos: [{ itemVendaId: 'item-1', destino: 'RETURN_TO_STOCK' }],
      }),
    ).rejects.toMatchObject<Partial<AppError>>({ code: 'VALIDATION_ERROR' });

    await expect(
      service.cancelarVenda({
        vendaId: 'venda-1',
        motivo: 'Cliente devolveu',
        destinos: [],
      }),
    ).rejects.toMatchObject<Partial<AppError>>({ code: 'VALIDATION_ERROR' });

    detalhePadrao.venda.situacao = 'CANCELLED';
    await expect(
      service.cancelarVenda({
        vendaId: 'venda-1',
        motivo: 'Nova tentativa',
        destinos: [{ itemVendaId: 'item-1', destino: 'RETURN_TO_STOCK' }],
      }),
    ).rejects.toMatchObject<Partial<AppError>>({ code: 'SALE_ALREADY_CANCELLED' });
  });
});
