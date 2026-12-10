import { QueryClient } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { AppProviders } from '@/app/providers/AppProviders';
import type { AppServices } from '@/app/providers/ServiceContainerContext';
import { AppRouter } from '@/app/routes/AppRouter';
import type { IAnalyticsRepository } from '@/modules/analytics/service/analytics.repository';
import { AnalyticsService } from '@/modules/analytics/service/analytics.service';
import type { AuthSessionState, AuthUser, SignUpOutcome } from '@/modules/auth/model/auth.types';
import type {
  AuthStateChangeCallback,
  IAuthRepository,
} from '@/modules/auth/service/auth.repository';
import { AuthService } from '@/modules/auth/service/auth.service';
import type { IDashboardRepository } from '@/modules/dashboard/service/dashboard.repository';
import { DashboardService } from '@/modules/dashboard/service/dashboard.service';
import type {
  DiaFuncionamento,
  Estabelecimento,
} from '@/modules/establishment/model/establishment.types';
import type { IEstablishmentRepository } from '@/modules/establishment/service/establishment.repository';
import { EstablishmentService } from '@/modules/establishment/service/establishment.service';
import type { IImportExportRepository } from '@/modules/imports-exports/service/import-export.repository';
import { ImportExportService } from '@/modules/imports-exports/service/import-export.service';
import {
  classificarSituacaoEstoque,
  type MovimentacaoEstoque,
  type SaldoProdutoEstoque,
} from '@/modules/inventory/model/inventory.types';
import type { IInventoryRepository } from '@/modules/inventory/service/inventory.repository';
import { InventoryService } from '@/modules/inventory/service/inventory.service';
import type { IProductRepository } from '@/modules/products/service/product.repository';
import { ProductService } from '@/modules/products/service/product.service';
import {
  calcularSubtotalItem,
  calcularTotalVenda,
  type ItemVenda,
  type Venda,
} from '@/modules/sales/model/sales.types';
import type { ISalesRepository } from '@/modules/sales/service/sales.repository';
import { SalesService } from '@/modules/sales/service/sales.service';
import { AppError } from '@/shared/types/errors';

class TransactionalSalesHarness {
  public user: AuthUser = {
    id: 'user-1',
    email: 'loja@exemplo.com',
    emailConfirmedAt: '2026-01-01T00:00:00Z',
  };
  public estabelecimento: Estabelecimento = {
    id: 'est-1',
    ownerUserId: 'user-1',
    nome: 'Empório Central',
    moeda: 'BRL',
    fusoHorario: 'America/Fortaleza',
    coberturaVendasManuaisDesde: null,
    criadoEm: '2026-01-01T10:00:00Z',
    atualizadoEm: '2026-01-01T10:00:00Z',
  };
  public dias: DiaFuncionamento[] = [];
  public saldos: SaldoProdutoEstoque[] = [
    {
      produtoId: 'prod-1',
      estabelecimentoId: 'est-1',
      categoriaId: null,
      categoriaNome: 'Bebidas',
      codigoReferencia: 'PRD-0001',
      nome: 'Suco Natural 1L',
      unidadeMedida: 'un',
      precoVendaAtual: 12.0,
      custoUnitarioAtual: 7.0,
      estoqueAtual: 10,
      estoqueMinimo: 2,
      ativo: true,
      situacaoEstoque: 'NORMAL',
      totalMovimentacoes: 1,
      somaMovimentacoes: 10,
      ultimaMovimentacaoEm: '2026-11-01T12:00:00Z',
    },
    {
      produtoId: 'prod-2',
      estabelecimentoId: 'est-1',
      categoriaId: null,
      categoriaNome: 'Laticínios',
      codigoReferencia: 'PRD-0002',
      nome: 'Queijo Minas',
      unidadeMedida: 'kg',
      precoVendaAtual: 40.0,
      custoUnitarioAtual: 25.0,
      estoqueAtual: 5.0,
      estoqueMinimo: 1.0,
      ativo: true,
      situacaoEstoque: 'NORMAL',
      totalMovimentacoes: 1,
      somaMovimentacoes: 5.0,
      ultimaMovimentacaoEm: '2026-11-01T12:00:00Z',
    },
  ];
  public movements: MovimentacaoEstoque[] = [];
  public sales: Venda[] = [
    {
      id: 'imp-venda-11111111',
      estabelecimentoId: 'est-1',
      loteImportacaoId: 'lote-1',
      codigoExterno: 'EXT-2025-001',
      idempotencyKey: null,
      dataHora: '2025-12-20T15:00:00Z',
      origem: 'IMPORT',
      situacao: 'COMPLETED',
      valorTotal: 24.0,
      canceladaEm: null,
      motivoCancelamento: null,
      criadoEm: '2026-01-02T10:00:00Z',
      atualizadoEm: '2026-01-02T10:00:00Z',
      quantidadeItens: 1,
      produtosResumo: 'Suco Natural 1L',
    },
  ];
  public saleItems: Record<string, ItemVenda[]> = {
    'imp-venda-11111111': [
      {
        id: 'imp-item-1',
        estabelecimentoId: 'est-1',
        vendaId: 'imp-venda-11111111',
        produtoId: 'prod-1',
        produtoNome: 'Suco Natural 1L',
        produtoCodigoReferencia: 'PRD-0001',
        produtoUnidadeMedida: 'un',
        produtoAtivo: true,
        codigoItemExterno: 'EXT-ITEM-1',
        quantidade: 2,
        precoUnitarioPraticado: 12.0,
        descontoTotal: 0,
        custoUnitarioNoMomento: 7.0,
        subtotal: 24.0,
        destinoCancelamento: null,
        criadoEm: '2026-01-02T10:00:00Z',
      },
    ],
  };
  public forceTxFailure = false;
  private listeners = new Set<AuthStateChangeCallback>();

  createServices(): AppServices {
    const authRepo: IAuthRepository = {
      getSessionState: async (): Promise<AuthSessionState> => ({
        status: 'authenticated',
        user: this.user,
      }),
      onAuthStateChange: (cb) => {
        this.listeners.add(cb);
        return () => {
          this.listeners.delete(cb);
        };
      },
      signInWithPassword: async () => this.user,
      signUpWithPassword: async (): Promise<SignUpOutcome> => ({
        user: this.user,
        requiresEmailConfirmation: false,
      }),
      resendConfirmationEmail: async () => undefined,
      signOut: async () => undefined,
      requestPasswordReset: async () => undefined,
      updatePassword: async () => this.user,
    };

    const estRepo: IEstablishmentRepository = {
      getEstabelecimentoDoUsuario: async () => this.estabelecimento,
      getDiasFuncionamentoDoUsuario: async () => this.dias,
      onboardingEstabelecimento: async () => this.estabelecimento,
      atualizarDadosBasicos: async () => this.estabelecimento,
      atualizarCoberturaManual: async () => this.estabelecimento,
      salvarConfiguracaoFuncionamento: async () => this.dias,
    };

    const prodRepo: IProductRepository = {
      listarCategorias: async () => [],
      criarCategoria: async () => {
        throw new Error('Not used');
      },
      atualizarCategoria: async () => {
        throw new Error('Not used');
      },
      alterarStatusCategoria: async () => {
        throw new Error('Not used');
      },
      listarProdutos: async () => [],
      obterProdutoPorId: async () => null,
      criarProdutoComAbertura: async () => {
        throw new Error('Not used');
      },
      atualizarProduto: async () => {
        throw new Error('Not used');
      },
      alterarStatusProduto: async () => {
        throw new Error('Not used');
      },
    };

    const invRepo: IInventoryRepository = {
      listarSaldos: async () =>
        this.saldos.map((s) => ({
          ...s,
          situacaoEstoque: classificarSituacaoEstoque(s.ativo, s.estoqueAtual, s.estoqueMinimo),
        })),
      listarMovimentacoes: async () => this.movements,
      registrarMovimentacaoManual: async () => {
        throw new Error('Not used');
      },
      verificarDisponibilidadeParaVenda: async (produtoId, qtd) => {
        const prod = this.saldos.find((s) => s.produtoId === produtoId);
        return {
          disponivel: Boolean(prod && prod.ativo && prod.estoqueAtual >= qtd),
          produtoId,
          ativo: Boolean(prod?.ativo),
          unidadeMedida: prod?.unidadeMedida ?? 'un',
          estoqueAtual: prod?.estoqueAtual ?? 0,
        };
      },
    };

    const salesRepo: ISalesRepository = {
      listarVendas: async (filtro = {}) =>
        this.sales.filter((v) => {
          if (filtro.situacao && filtro.situacao !== 'TODAS' && v.situacao !== filtro.situacao) {
            return false;
          }
          if (filtro.origem && filtro.origem !== 'TODAS' && v.origem !== filtro.origem) {
            return false;
          }
          if (filtro.produtoId && filtro.produtoId !== 'TODOS') {
            const itens = this.saleItems[v.id] ?? [];
            if (!itens.some((i) => i.produtoId === filtro.produtoId)) return false;
          }
          return true;
        }),
      listarItensVenda: async (vendaId) => this.saleItems[vendaId] ?? [],
      obterDetalheVenda: async (vendaId) => {
        const venda = this.sales.find((v) => v.id === vendaId);
        if (!venda) return null;
        return { venda, itens: this.saleItems[vendaId] ?? [] };
      },
      registrarVendaManual: async (payload) => {
        const existente = this.sales.find((s) => s.idempotencyKey === payload.idempotencyKey);
        if (existente) {
          return { ...existente, reaproveitadaIdempotencia: true };
        }

        const saldosBackup = this.saldos.map((s) => ({ ...s }));
        const movsBackup = [...this.movements];
        const salesBackup = [...this.sales];

        try {
          const vendaId = `venda-${this.sales.length + 1}`;
          const agora = new Date().toISOString();
          const novosItens: ItemVenda[] = [];

          for (const item of payload.itens) {
            const prod = this.saldos.find((s) => s.produtoId === item.produtoId);
            if (!prod || !prod.ativo) throw new AppError('INACTIVE_PRODUCT', 'Produto inativo.');
            if (prod.estoqueAtual < item.quantidade) {
              throw new AppError('INSUFFICIENT_STOCK', 'Saldo insuficiente.');
            }
            prod.estoqueAtual = Math.round((prod.estoqueAtual - item.quantidade) * 1000) / 1000;
            prod.somaMovimentacoes =
              Math.round((prod.somaMovimentacoes - item.quantidade) * 1000) / 1000;

            const subtotal = calcularSubtotalItem(
              item.quantidade,
              item.precoUnitarioPraticado,
              item.descontoTotal,
            );
            novosItens.push({
              id: `iv-${vendaId}-${novosItens.length + 1}`,
              estabelecimentoId: 'est-1',
              vendaId,
              produtoId: prod.produtoId,
              produtoNome: prod.nome,
              produtoCodigoReferencia: prod.codigoReferencia,
              produtoUnidadeMedida: prod.unidadeMedida,
              produtoAtivo: prod.ativo,
              codigoItemExterno: null,
              quantidade: item.quantidade,
              precoUnitarioPraticado: item.precoUnitarioPraticado,
              descontoTotal: item.descontoTotal,
              custoUnitarioNoMomento: prod.custoUnitarioAtual,
              subtotal,
              destinoCancelamento: null,
              criadoEm: agora,
            });
            this.movements.push({
              id: `mov-${this.movements.length + 1}`,
              estabelecimentoId: 'est-1',
              produtoId: prod.produtoId,
              produtoNome: prod.nome,
              produtoCodigoReferencia: prod.codigoReferencia,
              produtoUnidadeMedida: prod.unidadeMedida,
              produtoAtivo: prod.ativo,
              vendaId,
              loteImportacaoId: null,
              tipo: 'SALE_OUT',
              quantidadeDelta: -item.quantidade,
              dataHora: agora,
              origem: 'VENDA_MANUAL',
              observacao: `Venda #${vendaId}`,
              criadoEm: agora,
            });
          }

          if (this.forceTxFailure) {
            throw new AppError('UNKNOWN_ERROR', 'Falha transacional simulada no banco.');
          }

          const novaVenda: Venda = {
            id: vendaId,
            estabelecimentoId: 'est-1',
            loteImportacaoId: null,
            codigoExterno: null,
            idempotencyKey: payload.idempotencyKey,
            dataHora: agora,
            origem: 'MANUAL',
            situacao: 'COMPLETED',
            valorTotal: calcularTotalVenda(novosItens),
            canceladaEm: null,
            motivoCancelamento: null,
            criadoEm: agora,
            atualizadoEm: agora,
            quantidadeItens: novosItens.length,
            produtosResumo: novosItens.map((i) => i.produtoNome).join(', '),
          };
          this.sales.unshift(novaVenda);
          this.saleItems[vendaId] = novosItens;
          return novaVenda;
        } catch (err) {
          this.saldos = saldosBackup;
          this.movements = movsBackup;
          this.sales = salesBackup;
          throw err;
        }
      },
      cancelarVenda: async (payload) => {
        const venda = this.sales.find((s) => s.id === payload.vendaId);
        if (!venda) throw new AppError('NOT_FOUND', 'Venda não encontrada.');
        if (venda.situacao === 'CANCELLED') {
          throw new AppError('SALE_ALREADY_CANCELLED', 'Venda já cancelada.');
        }

        const agora = new Date().toISOString();
        venda.situacao = 'CANCELLED';
        venda.motivoCancelamento = payload.motivo;
        venda.canceladaEm = agora;

        const itens = this.saleItems[venda.id] ?? [];
        for (const dest of payload.destinos) {
          const item = itens.find((i) => i.id === dest.itemVendaId);
          if (!item) continue;
          item.destinoCancelamento = dest.destino;

          if (venda.origem === 'MANUAL' && dest.destino === 'RETURN_TO_STOCK') {
            const prod = this.saldos.find((s) => s.produtoId === item.produtoId);
            if (prod) {
              prod.estoqueAtual = Math.round((prod.estoqueAtual + item.quantidade) * 1000) / 1000;
            }
            this.movements.push({
              id: `mov-${this.movements.length + 1}`,
              estabelecimentoId: 'est-1',
              produtoId: item.produtoId,
              produtoNome: item.produtoNome,
              produtoCodigoReferencia: item.produtoCodigoReferencia,
              produtoUnidadeMedida: item.produtoUnidadeMedida,
              produtoAtivo: item.produtoAtivo,
              vendaId: venda.id,
              loteImportacaoId: null,
              tipo: 'SALE_RETURN',
              quantidadeDelta: item.quantidade,
              dataHora: agora,
              origem: 'CANCELAMENTO_VENDA',
              observacao: payload.motivo,
              criadoEm: agora,
            });
          }
        }

        return { ...venda };
      },
    };

    const importExportRepo: IImportExportRepository = {
      listarLotes: async () => [],
      exportarVendasEstruturadas: async () => [],
      importarCatalogoLote: async () => {
        throw new Error('Not used');
      },
      importarVendasHistoricasLote: async () => {
        throw new Error('Not used');
      },
      importarPosicaoEstoqueLote: async () => {
        throw new Error('Not used');
      },
    };

    const dashboardRepo: IDashboardRepository = {
      obterResumoVendas: async () => {
        throw new Error('Not used');
      },
      obterSituacaoEstoqueAtual: async () => {
        throw new Error('Not used');
      },
    };

    const analyticsRepo: IAnalyticsRepository = {
      obterOpcoesFiltro: async () => ({ categorias: [], produtos: [] }),
      obterBaseAnalise: async () => {
        throw new Error('Not used');
      },
    };

    return {
      authService: new AuthService(authRepo),
      establishmentService: new EstablishmentService(estRepo),
      productService: new ProductService(prodRepo),
      inventoryService: new InventoryService(invRepo),
      salesService: new SalesService(salesRepo, invRepo),
      importExportService: new ImportExportService(importExportRepo, prodRepo, invRepo),
      dashboardService: new DashboardService(dashboardRepo),
      analyticsService: new AnalyticsService(analyticsRepo),
    };
  }
}

function renderSales(harness: TransactionalSalesHarness) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <MemoryRouter initialEntries={['/vendas']}>
      <AppProviders services={harness.createServices()} queryClient={queryClient}>
        <AppRouter />
      </AppProviders>
    </MemoryRouter>,
  );
}

describe('Fluxos integrados de Vendas, Snapshots, Rollback e Cancelamento (MOD-003)', () => {
  it('registra venda multi-item, consolida item repetido, reverte em falha, preserva snapshots e cancela MANUAL (retorno/perda) e IMPORT', async () => {
    const harness = new TransactionalSalesHarness();
    renderSales(harness);

    expect(await screen.findByRole('heading', { name: 'Vendas' })).toBeInTheDocument();
    expect(await screen.findByText(/EXT-2025-001/)).toBeInTheDocument();

    // 1. Vai para aba Registrar venda
    fireEvent.click(screen.getByRole('tab', { name: 'Registrar venda' }));
    expect(await screen.findByLabelText('Produto ativo')).toBeInTheDocument();

    // Adiciona 2 un de Suco Natural 1L a preço ajustado 11,50 e desconto 1,00 -> subtotal 22,00
    fireEvent.input(screen.getByLabelText('Quantidade (un)'), { target: { value: '2' } });
    fireEvent.input(screen.getByLabelText('Preço praticado (BRL)'), { target: { value: '11,50' } });
    fireEvent.input(screen.getByLabelText('Desconto total do item (BRL)'), {
      target: { value: '1,00' },
    });
    expect(await screen.findByText('R$ 22,00')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Adicionar item' }));

    // Consolida mais 1 un do mesmo Suco Natural 1L (total 3 un, desconto 1,00, subtotal 33,50)
    fireEvent.input(screen.getByLabelText('Quantidade (un)'), { target: { value: '1' } });
    fireEvent.click(await screen.findByRole('button', { name: 'Consolidar item' }));
    expect(await screen.findByText('3 un')).toBeInTheDocument();

    // Adiciona 0,500 kg de Queijo Minas a R$ 40,00 sem desconto -> subtotal 20,00
    fireEvent.change(screen.getByLabelText('Produto ativo'), { target: { value: 'prod-2' } });
    fireEvent.input(screen.getByLabelText('Quantidade (kg)'), { target: { value: '0,5' } });
    fireEvent.click(await screen.findByRole('button', { name: 'Adicionar item' }));

    // Total esperado: 33,50 + 20,00 = 53,50
    expect(await screen.findByText('R$ 53,50')).toBeInTheDocument();

    // 2. Testa falha transacional antes de confirmar -> nada fica parcialmente gravado
    harness.forceTxFailure = true;
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar venda' }));
    expect(await screen.findByText('Falha transacional simulada no banco.')).toBeInTheDocument();
    expect(harness.saldos[0].estoqueAtual).toBe(10);
    expect(harness.saldos[1].estoqueAtual).toBe(5);
    expect(harness.movements).toHaveLength(0);

    // 3. Desativa falha e reenvia (com a mesma chave de idempotência preservada)
    harness.forceTxFailure = false;
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar venda' }));

    await waitFor(() => {
      expect(harness.sales).toHaveLength(2);
      expect(harness.saldos[0].estoqueAtual).toBe(7); // 10 - 3
      expect(harness.saldos[1].estoqueAtual).toBe(4.5); // 5 - 0.5
      expect(harness.movements.filter((m) => m.tipo === 'SALE_OUT')).toHaveLength(2);
    });

    // Simula alteração posterior do cadastro do produto -> snapshots preservados no detalhe
    harness.saldos[0].precoVendaAtual = 99.0;
    harness.saldos[0].custoUnitarioAtual = 50.0;

    // Volta automaticamente ao histórico após confirmação
    const novaVendaId = harness.sales[0].id;
    fireEvent.click(
      await screen.findByRole('button', {
        name: `Ver detalhes da venda #${novaVendaId.slice(0, 8)}`,
      }),
    );
    const detailDialog = screen.getByRole('dialog');
    expect(await within(detailDialog).findByText('R$ 11,50')).toBeInTheDocument();
    expect(within(detailDialog).getByText('R$ 7,00')).toBeInTheDocument(); // custo snapshot original!
    expect(within(detailDialog).getByText('R$ 53,50')).toBeInTheDocument();

    // 4. Inicia cancelamento integral a partir do detalhe: Suco -> RETURN_TO_STOCK, Queijo -> LOSS
    fireEvent.click(within(detailDialog).getByRole('button', { name: 'Cancelar venda' }));
    const cancelDialog = screen.getByRole('dialog');
    expect(
      await within(cancelDialog).findByText('Efeito transacional no estoque'),
    ).toBeInTheDocument();
    fireEvent.input(within(cancelDialog).getByLabelText('Motivo do cancelamento'), {
      target: { value: 'Cliente devolveu suco; queijo avariado' },
    });
    fireEvent.click(
      within(cancelDialog).getByRole('button', { name: 'Classificar Queijo Minas como perda' }),
    );
    fireEvent.click(
      within(cancelDialog).getByRole('button', { name: 'Confirmar cancelamento integral' }),
    );

    await waitFor(() => {
      expect(harness.sales[0].situacao).toBe('CANCELLED');
      expect(harness.saldos[0].estoqueAtual).toBe(10); // 7 + 3 retornou via SALE_RETURN
      expect(harness.saldos[1].estoqueAtual).toBe(4.5); // LOSS não retorna nem gera segunda baixa
      expect(harness.movements.filter((m) => m.tipo === 'SALE_RETURN')).toHaveLength(1);
    });

    // Venda cancelada não exibe botão Cancelar novamente
    await waitFor(() => {
      expect(
        screen.queryByRole('button', { name: `Cancelar venda #${novaVendaId.slice(0, 8)}` }),
      ).not.toBeInTheDocument();
    });

    // 5. Cancela venda histórica IMPORT -> diferencia origem IMPORT e não altera estoque
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar venda #imp-vend' }));
    const importCancelDialog = screen.getByRole('dialog');
    expect(
      await within(importCancelDialog).findByText('Venda histórica importada (IMPORT)'),
    ).toBeInTheDocument();
    fireEvent.input(within(importCancelDialog).getByLabelText('Motivo do cancelamento'), {
      target: { value: 'Ajuste histórico importado' },
    });
    fireEvent.click(
      within(importCancelDialog).getByRole('button', { name: 'Confirmar cancelamento integral' }),
    );

    await waitFor(() => {
      expect(harness.sales[1].situacao).toBe('CANCELLED');
      expect(harness.saldos[0].estoqueAtual).toBe(10); // Permanece inalterado!
    });
  });
});
