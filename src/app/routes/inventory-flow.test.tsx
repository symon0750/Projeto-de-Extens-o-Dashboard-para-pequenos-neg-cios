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
import type {
  IInventoryRepository,
  ListarMovimentacoesRepositoryFilter,
  RegistrarMovimentacaoManualRepositoryPayload,
} from '@/modules/inventory/service/inventory.repository';
import { InventoryService } from '@/modules/inventory/service/inventory.service';
import type { IProductRepository } from '@/modules/products/service/product.repository';
import { ProductService } from '@/modules/products/service/product.service';
import type { ISalesRepository } from '@/modules/sales/service/sales.repository';
import { SalesService } from '@/modules/sales/service/sales.service';
import { AppError } from '@/shared/types/errors';

class TransactionalInventoryHarness {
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
      categoriaId: 'cat-1',
      categoriaNome: 'Bebidas',
      codigoReferencia: 'PRD-0001',
      nome: 'Suco Natural 1L',
      unidadeMedida: 'un',
      precoVendaAtual: 11.5,
      custoUnitarioAtual: 6.0,
      estoqueAtual: 8,
      estoqueMinimo: 5,
      ativo: true,
      situacaoEstoque: 'NORMAL',
      totalMovimentacoes: 1,
      somaMovimentacoes: 8,
      ultimaMovimentacaoEm: '2026-11-01T12:00:00Z',
    },
    {
      produtoId: 'prod-2',
      estabelecimentoId: 'est-1',
      categoriaId: null,
      categoriaNome: null,
      codigoReferencia: 'PRD-0002',
      nome: 'Queijo Minas',
      unidadeMedida: 'kg',
      precoVendaAtual: 48.0,
      custoUnitarioAtual: 30.0,
      estoqueAtual: 1.5,
      estoqueMinimo: 2.0,
      ativo: true,
      situacaoEstoque: 'ESTOQUE_BAIXO',
      totalMovimentacoes: 1,
      somaMovimentacoes: 1.5,
      ultimaMovimentacaoEm: '2026-11-02T12:00:00Z',
    },
    {
      produtoId: 'prod-3',
      estabelecimentoId: 'est-1',
      categoriaId: null,
      categoriaNome: null,
      codigoReferencia: 'PRD-0003',
      nome: 'Farinha Especial',
      unidadeMedida: 'kg',
      precoVendaAtual: 9.0,
      custoUnitarioAtual: null,
      estoqueAtual: 0,
      estoqueMinimo: 3,
      ativo: true,
      situacaoEstoque: 'SEM_ESTOQUE',
      totalMovimentacoes: 0,
      somaMovimentacoes: 0,
      ultimaMovimentacaoEm: null,
    },
    {
      produtoId: 'prod-4',
      estabelecimentoId: 'est-1',
      categoriaId: null,
      categoriaNome: null,
      codigoReferencia: 'PRD-0004',
      nome: 'Produto Desativado',
      unidadeMedida: 'un',
      precoVendaAtual: 5.0,
      custoUnitarioAtual: null,
      estoqueAtual: 0,
      estoqueMinimo: 1,
      ativo: false,
      situacaoEstoque: 'INATIVO',
      totalMovimentacoes: 1,
      somaMovimentacoes: 0,
      ultimaMovimentacaoEm: '2026-10-15T12:00:00Z',
    },
  ];
  public movements: MovimentacaoEstoque[] = [
    {
      id: 'mov-open-1',
      estabelecimentoId: 'est-1',
      produtoId: 'prod-1',
      produtoNome: 'Suco Natural 1L',
      produtoCodigoReferencia: 'PRD-0001',
      produtoUnidadeMedida: 'un',
      produtoAtivo: true,
      vendaId: null,
      loteImportacaoId: null,
      tipo: 'OPENING',
      quantidadeDelta: 8,
      dataHora: '2026-11-01T12:00:00Z',
      origem: 'CADASTRO_PRODUTO',
      observacao: 'Saldo inicial informado no cadastro',
      criadoEm: '2026-11-01T12:00:00Z',
    },
    {
      id: 'mov-open-2',
      estabelecimentoId: 'est-1',
      produtoId: 'prod-2',
      produtoNome: 'Queijo Minas',
      produtoCodigoReferencia: 'PRD-0002',
      produtoUnidadeMedida: 'kg',
      produtoAtivo: true,
      vendaId: null,
      loteImportacaoId: null,
      tipo: 'OPENING',
      quantidadeDelta: 1.5,
      dataHora: '2026-11-02T12:00:00Z',
      origem: 'CADASTRO_PRODUTO',
      observacao: 'Abertura fracionável',
      criadoEm: '2026-11-02T12:00:00Z',
    },
  ];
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
      listarCategorias: async () => [
        {
          id: 'cat-1',
          estabelecimentoId: 'est-1',
          nome: 'Bebidas',
          nomeNormalizado: 'bebidas',
          ativa: true,
          produtosVinculados: 1,
          criadoEm: '2026-01-01T10:00:00Z',
          atualizadoEm: '2026-01-01T10:00:00Z',
        },
      ],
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
      listarMovimentacoes: async (filtro: ListarMovimentacoesRepositoryFilter = {}) =>
        this.movements.filter((m) => {
          if (filtro.produtoId && m.produtoId !== filtro.produtoId) return false;
          if (filtro.tipo && m.tipo !== filtro.tipo) return false;
          if (filtro.dataInicioISO && m.dataHora.slice(0, 10) < filtro.dataInicioISO) return false;
          if (filtro.dataFimISO && m.dataHora.slice(0, 10) > filtro.dataFimISO) return false;
          return true;
        }),
      registrarMovimentacaoManual: async (
        payload: RegistrarMovimentacaoManualRepositoryPayload,
      ) => {
        const saldosBackup = this.saldos.map((s) => ({ ...s }));
        const movsBackup = [...this.movements];

        try {
          const idx = this.saldos.findIndex((s) => s.produtoId === payload.produtoId);
          if (idx < 0) throw new AppError('NOT_FOUND', 'Produto não encontrado.');
          const prod = this.saldos[idx];
          if (!prod.ativo) {
            throw new AppError(
              'INACTIVE_PRODUCT',
              'Produto inativo não pode receber movimentações manuais.',
            );
          }
          const novoSaldo = Math.round((prod.estoqueAtual + payload.quantidadeDelta) * 1000) / 1000;
          if (novoSaldo < 0) {
            throw new AppError('INSUFFICIENT_STOCK', 'Saldo insuficiente.');
          }
          prod.estoqueAtual = novoSaldo;
          prod.somaMovimentacoes =
            Math.round((prod.somaMovimentacoes + payload.quantidadeDelta) * 1000) / 1000;
          prod.totalMovimentacoes += 1;
          prod.ultimaMovimentacaoEm = payload.dataHoraISO;

          if (this.forceTxFailure) {
            throw new AppError('UNKNOWN_ERROR', 'Falha transacional simulada no livro.');
          }

          const nova: MovimentacaoEstoque = {
            id: `mov-${this.movements.length + 1}`,
            estabelecimentoId: prod.estabelecimentoId,
            produtoId: prod.produtoId,
            produtoNome: prod.nome,
            produtoCodigoReferencia: prod.codigoReferencia,
            produtoUnidadeMedida: prod.unidadeMedida,
            produtoAtivo: prod.ativo,
            vendaId: null,
            loteImportacaoId: null,
            tipo: payload.tipo,
            quantidadeDelta: payload.quantidadeDelta,
            dataHora: payload.dataHoraISO,
            origem: 'MANUAL',
            observacao: payload.observacao,
            criadoEm: new Date().toISOString(),
          };
          this.movements.unshift(nova);
          return nova;
        } catch (err) {
          this.saldos = saldosBackup;
          this.movements = movsBackup;
          throw err;
        }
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
      listarVendas: async () => [],
      obterDetalheVenda: async () => null,
      listarItensVenda: async () => [],
      registrarVendaManual: async () => {
        throw new Error('Not used');
      },
      cancelarVenda: async () => {
        throw new Error('Not used');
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

function renderInventory(harness: TransactionalInventoryHarness) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <MemoryRouter initialEntries={['/estoque']}>
      <AppProviders services={harness.createServices()} queryClient={queryClient}>
        <AppRouter />
      </AppProviders>
    </MemoryRouter>,
  );
}

describe('Fluxos integrados de Estoque e Histórico (MOD-002)', () => {
  it('exibe saldos e alertas, registra ENTRY/ADJUSTMENT/LOSS com prévia e rollback atômico, e exibe abertura no histórico imutável', async () => {
    const harness = new TransactionalInventoryHarness();
    renderInventory(harness);

    expect(await screen.findByRole('heading', { name: 'Estoque' })).toBeInTheDocument();
    expect(await screen.findByText('Suco Natural 1L')).toBeInTheDocument();
    expect(screen.getByText('Queijo Minas')).toBeInTheDocument();
    expect(screen.getByText('Farinha Especial')).toBeInTheDocument();

    // Produto inativo tem botão Movimentar desabilitado, mas Histórico habilitado
    expect(screen.getByRole('button', { name: 'Movimentar Produto Desativado' })).toBeDisabled();
    expect(
      screen.getByRole('button', { name: 'Ver histórico de Produto Desativado' }),
    ).toBeEnabled();

    // 1. Abrir movimentação para Suco Natural 1L (8 un)
    fireEvent.click(screen.getByRole('button', { name: 'Movimentar Suco Natural 1L' }));
    const dialog = screen.getByRole('dialog');

    // Não oferece SALE_OUT, SALE_RETURN ou OPENING como opção manual
    const tipoSelect = within(dialog).getByLabelText('Tipo de operação') as HTMLSelectElement;
    const opcoes = Array.from(tipoSelect.options).map((o) => o.value);
    expect(opcoes).toEqual(['ENTRY', 'ADJUSTMENT', 'LOSS']);

    // Testa prévia negativa em LOSS -> botão Confirmar desabilitado
    fireEvent.change(tipoSelect, { target: { value: 'LOSS' } });
    fireEvent.input(within(dialog).getByLabelText('Quantidade (un)'), {
      target: { value: '12' },
    });
    expect(
      await within(dialog).findByText(
        'A movimentação resultaria em saldo negativo, o que não é permitido.',
      ),
    ).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Confirmar movimentação' })).toBeDisabled();

    // Testa ENTRY válida (+5 un -> 8 + 5 = 13 un)
    fireEvent.change(tipoSelect, { target: { value: 'ENTRY' } });
    fireEvent.input(within(dialog).getByLabelText('Quantidade (un)'), {
      target: { value: '5' },
    });
    fireEvent.input(within(dialog).getByLabelText('Observação (opcional)'), {
      target: { value: 'Reposição semanal' },
    });
    expect(await within(dialog).findByText('13 un')).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Confirmar movimentação' }));

    await waitFor(() => {
      expect(harness.saldos[0].estoqueAtual).toBe(13);
      expect(harness.movements[0].tipo).toBe('ENTRY');
      expect(harness.movements[0].quantidadeDelta).toBe(5);
    });

    // 2. Testa ADJUSTMENT negativo explícito (-3 un -> 13 - 3 = 10 un)
    fireEvent.click(screen.getByRole('button', { name: 'Movimentar Suco Natural 1L' }));
    const adjDialog = screen.getByRole('dialog');
    fireEvent.change(within(adjDialog).getByLabelText('Tipo de operação'), {
      target: { value: 'ADJUSTMENT' },
    });
    fireEvent.click(within(adjDialog).getByRole('button', { name: 'Reduzir saldo (-)' }));
    fireEvent.input(within(adjDialog).getByLabelText('Quantidade (un)'), {
      target: { value: '3' },
    });
    expect(await within(adjDialog).findByText('10 un')).toBeInTheDocument();
    fireEvent.click(within(adjDialog).getByRole('button', { name: 'Confirmar movimentação' }));

    await waitFor(() => {
      expect(harness.saldos[0].estoqueAtual).toBe(10);
      expect(harness.movements[0].tipo).toBe('ADJUSTMENT');
      expect(harness.movements[0].quantidadeDelta).toBe(-3);
    });

    // 3. Testa LOSS válida (-1 un -> 10 - 1 = 9 un)
    fireEvent.click(screen.getByRole('button', { name: 'Movimentar Suco Natural 1L' }));
    const lossDialog = screen.getByRole('dialog');
    fireEvent.change(within(lossDialog).getByLabelText('Tipo de operação'), {
      target: { value: 'LOSS' },
    });
    fireEvent.input(within(lossDialog).getByLabelText('Quantidade (un)'), {
      target: { value: '1' },
    });
    expect(await within(lossDialog).findByText('9 un')).toBeInTheDocument();
    fireEvent.click(within(lossDialog).getByRole('button', { name: 'Confirmar movimentação' }));

    await waitFor(() => {
      expect(harness.saldos[0].estoqueAtual).toBe(9);
      expect(harness.movements[0].tipo).toBe('LOSS');
      expect(harness.movements[0].quantidadeDelta).toBe(-1);
    });

    // 4. Simula falha transacional -> saldo e histórico permanecem intactos (rollback)
    harness.forceTxFailure = true;
    fireEvent.click(screen.getByRole('button', { name: 'Movimentar Suco Natural 1L' }));
    const failDialog = screen.getByRole('dialog');
    fireEvent.input(within(failDialog).getByLabelText('Quantidade (un)'), {
      target: { value: '2' },
    });
    fireEvent.click(within(failDialog).getByRole('button', { name: 'Confirmar movimentação' }));

    expect(
      await within(failDialog).findByText('Falha transacional simulada no livro.'),
    ).toBeInTheDocument();
    expect(harness.saldos[0].estoqueAtual).toBe(9);
    expect(harness.movements).toHaveLength(5);
    fireEvent.click(within(failDialog).getByRole('button', { name: 'Cancelar' }));
    harness.forceTxFailure = false;

    // 5. Abre histórico filtrado para Suco Natural 1L e confirma OPENING + ENTRY + ADJUSTMENT + LOSS sem botões de edição/exclusão
    fireEvent.click(screen.getByRole('button', { name: 'Ver histórico de Suco Natural 1L' }));
    expect(
      await screen.findByRole('heading', { name: 'Livro de movimentações' }),
    ).toBeInTheDocument();
    expect(await screen.findByText('Abertura inicial')).toBeInTheDocument();
    expect(screen.getByText('Entrada manual')).toBeInTheDocument();
    expect(screen.getByText('Ajuste de saldo')).toBeInTheDocument();
    expect(screen.getByText('Perda / avaria')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Excluir/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Editar/i })).not.toBeInTheDocument();
  });
});
