import { QueryClient } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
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
import type {
  DashboardEstoqueAtual,
  DashboardVendasResumo,
} from '@/modules/dashboard/model/dashboard.types';
import type {
  ConsultarDashboardVendasParams,
  IDashboardRepository,
} from '@/modules/dashboard/service/dashboard.repository';
import { DashboardService } from '@/modules/dashboard/service/dashboard.service';
import type {
  DiaFuncionamento,
  Estabelecimento,
} from '@/modules/establishment/model/establishment.types';
import type { IEstablishmentRepository } from '@/modules/establishment/service/establishment.repository';
import { EstablishmentService } from '@/modules/establishment/service/establishment.service';
import type { IImportExportRepository } from '@/modules/imports-exports/service/import-export.repository';
import { ImportExportService } from '@/modules/imports-exports/service/import-export.service';
import type { IInventoryRepository } from '@/modules/inventory/service/inventory.repository';
import { InventoryService } from '@/modules/inventory/service/inventory.service';
import type { IProductRepository } from '@/modules/products/service/product.repository';
import { ProductService } from '@/modules/products/service/product.service';
import type { ISalesRepository } from '@/modules/sales/service/sales.repository';
import { SalesService } from '@/modules/sales/service/sales.service';

class DashboardHarness {
  public user: AuthUser = {
    id: 'user-dash-1',
    email: 'loja@exemplo.com',
    emailConfirmedAt: '2026-01-01T00:00:00Z',
  };
  public estabelecimento: Estabelecimento = {
    id: 'est-dash-1',
    ownerUserId: 'user-dash-1',
    nome: 'Armazém Nordeste',
    moeda: 'BRL',
    fusoHorario: 'America/Fortaleza',
    coberturaVendasManuaisDesde: '2026-11-20',
    criadoEm: '2026-01-01T10:00:00Z',
    atualizadoEm: '2026-01-01T10:00:00Z',
  };
  public dias: DiaFuncionamento[] = [];
  public failSales = false;
  public callsVendas: ConsultarDashboardVendasParams[] = [];
  public stockReadCount = 0;

  public resumoComDados: DashboardVendasResumo = {
    periodo: {
      dataInicio: '2026-11-11',
      dataFim: '2026-12-10',
      granularidade: 'DAY',
      fusoHorario: 'America/Fortaleza',
      moeda: 'BRL',
    },
    resumo: {
      faturamentoTotal: 198.5,
      quantidadeVendas: 4,
      ticketMedio: 49.63,
      vendasManuaisValidas: 3,
      vendasImportadasValidas: 1,
      vendasCanceladasPeriodo: 2,
    },
    quantidadesPorUnidade: [
      {
        unidadeMedida: 'un',
        quantidadeTotal: 12,
        faturamentoTotal: 108.5,
        frequenciaVendas: 3,
        produtosDistintos: 1,
      },
      {
        unidadeMedida: 'kg',
        quantidadeTotal: 2.25,
        faturamentoTotal: 90,
        frequenciaVendas: 2,
        produtosDistintos: 1,
      },
    ],
    rankingProdutos: [
      {
        produtoId: 'p1',
        codigoReferencia: 'PRD-0001',
        nome: 'Suco Integral',
        categoriaId: 'c1',
        categoriaNome: 'Bebidas',
        unidadeMedida: 'un',
        ativo: true,
        quantidadeVendida: 12,
        faturamento: 108.5,
        frequenciaVendas: 3,
      },
      {
        produtoId: 'p2',
        codigoReferencia: 'PRD-0002',
        nome: 'Queijo Coalho',
        categoriaId: 'c2',
        categoriaNome: 'Laticínios',
        unidadeMedida: 'kg',
        ativo: true,
        quantidadeVendida: 2.25,
        faturamento: 90,
        frequenciaVendas: 4,
      },
    ],
    desempenhoCategorias: [
      {
        categoriaId: 'c1',
        categoriaNome: 'Bebidas',
        faturamento: 108.5,
        frequenciaVendas: 3,
        produtosDistintos: 1,
        quantidadesPorUnidade: [{ unidadeMedida: 'un', quantidadeVendida: 12 }],
      },
      {
        categoriaId: 'c2',
        categoriaNome: 'Laticínios',
        faturamento: 90,
        frequenciaVendas: 4,
        produtosDistintos: 1,
        quantidadesPorUnidade: [{ unidadeMedida: 'kg', quantidadeVendida: 2.25 }],
      },
    ],
    serieTemporal: [
      {
        bucketChave: '2026-12-08',
        periodoInicio: '2026-12-08',
        periodoFim: '2026-12-08',
        faturamento: null,
        quantidadeVendas: null,
        coberturaStatus: 'SEM_COBERTURA',
        diasFuncionamento: 1,
        diasFuncionamentoCobertos: 0,
        diasSemProgramacao: 0,
      },
      {
        bucketChave: '2026-12-09',
        periodoInicio: '2026-12-09',
        periodoFim: '2026-12-09',
        faturamento: 0,
        quantidadeVendas: 0,
        coberturaStatus: 'COBERTO_ZERO',
        diasFuncionamento: 1,
        diasFuncionamentoCobertos: 1,
        diasSemProgramacao: 0,
      },
      {
        bucketChave: '2026-12-10',
        periodoInicio: '2026-12-10',
        periodoFim: '2026-12-10',
        faturamento: 198.5,
        quantidadeVendas: 4,
        coberturaStatus: 'COBERTO',
        diasFuncionamento: 1,
        diasFuncionamentoCobertos: 1,
        diasSemProgramacao: 0,
      },
    ],
    cobertura: {
      diasNoPeriodo: 30,
      diasAteHoje: 30,
      diasSemProgramacao: 0,
      diasFuncionamento: 25,
      diasFuncionamentoCobertos: 20,
      diasCobertos: 20,
      diasSemCobertura: 5,
      coberturaManualDesde: '2026-11-20',
      lotesCompletosNoPeriodo: 0,
      temCoberturaCompleta: false,
      temCoberturaParcial: true,
    },
  };

  public resumoSemVendas: DashboardVendasResumo = {
    periodo: {
      dataInicio: '2026-01-01',
      dataFim: '2026-01-10',
      granularidade: 'DAY',
      fusoHorario: 'America/Fortaleza',
      moeda: 'BRL',
    },
    resumo: {
      faturamentoTotal: 0,
      quantidadeVendas: 0,
      ticketMedio: null,
      vendasManuaisValidas: 0,
      vendasImportadasValidas: 0,
      vendasCanceladasPeriodo: 0,
    },
    quantidadesPorUnidade: [],
    rankingProdutos: [],
    desempenhoCategorias: [],
    serieTemporal: [
      {
        bucketChave: '2026-01-01',
        periodoInicio: '2026-01-01',
        periodoFim: '2026-01-01',
        faturamento: null,
        quantidadeVendas: null,
        coberturaStatus: 'SEM_COBERTURA',
        diasFuncionamento: 1,
        diasFuncionamentoCobertos: 0,
        diasSemProgramacao: 0,
      },
    ],
    cobertura: {
      diasNoPeriodo: 10,
      diasAteHoje: 10,
      diasSemProgramacao: 0,
      diasFuncionamento: 9,
      diasFuncionamentoCobertos: 0,
      diasCobertos: 0,
      diasSemCobertura: 9,
      coberturaManualDesde: '2026-11-20',
      lotesCompletosNoPeriodo: 0,
      temCoberturaCompleta: false,
      temCoberturaParcial: false,
    },
  };

  public estoqueAtual: DashboardEstoqueAtual = {
    resumo: {
      totalProdutosAtivos: 5,
      totalProdutosInativos: 2,
      produtosEstoqueBaixo: 1,
      produtosSemEstoque: 1,
      produtosEstoqueNormal: 3,
      produtosComCusto: 4,
      produtosSemCusto: 1,
      produtosComSaldoSemCusto: 1,
      valorEstimadoEstoque: 430,
    },
    alertasReposicao: [
      {
        produtoId: 'p2',
        codigoReferencia: 'PRD-0002',
        nome: 'Queijo Coalho',
        categoriaNome: 'Laticínios',
        unidadeMedida: 'kg',
        estoqueAtual: 0,
        estoqueMinimo: 2,
        situacaoEstoque: 'SEM_ESTOQUE',
        custoUnitarioAtual: 30,
      },
      {
        produtoId: 'p1',
        codigoReferencia: 'PRD-0001',
        nome: 'Suco Integral',
        categoriaNome: 'Bebidas',
        unidadeMedida: 'un',
        estoqueAtual: 3,
        estoqueMinimo: 6,
        situacaoEstoque: 'ESTOQUE_BAIXO',
        custoUnitarioAtual: 5,
      },
    ],
  };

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
      salvarConfiguracaoFuncionamento: async () => [],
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
      listarSaldos: async () => [],
      listarMovimentacoes: async () => [],
      registrarMovimentacaoManual: async () => {
        throw new Error('Not used');
      },
      verificarDisponibilidadeParaVenda: async () => {
        throw new Error('Not used');
      },
    };

    const salesRepo: ISalesRepository = {
      listarVendas: async () => [],
      listarItensVenda: async () => [],
      obterDetalheVenda: async () => null,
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
      obterResumoVendas: async (params) => {
        this.callsVendas.push(params);
        if (this.failSales) {
          throw new Error('Falha simulada ao consultar vendas');
        }
        if (params.dataInicio === '2026-01-01' && params.dataFim === '2026-01-10') {
          return this.resumoSemVendas;
        }
        return {
          ...this.resumoComDados,
          periodo: {
            ...this.resumoComDados.periodo,
            dataInicio: params.dataInicio,
            dataFim: params.dataFim,
            granularidade: params.granularidade,
          },
        };
      },
      obterSituacaoEstoqueAtual: async () => {
        this.stockReadCount += 1;
        return this.estoqueAtual;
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

function renderDashboard(harness: DashboardHarness) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <MemoryRouter initialEntries={['/dashboard']}>
      <AppProviders services={harness.createServices()} queryClient={queryClient}>
        <AppRouter />
      </AppProviders>
    </MemoryRouter>,
  );
}

describe('Fluxos do Dashboard Geral (MOD-005 — UC-008, UC-009, UC-011)', () => {
  it('exibe KPIs-001..008, exclusão de canceladas, unidades separadas, alertas e explicações sem permitir mutações', async () => {
    const harness = new DashboardHarness();
    renderDashboard(harness);

    await waitFor(() => {
      expect(screen.getByTestId('kpi-001-valor')).toHaveTextContent('R$ 198,50');
    });

    expect(screen.getByTestId('kpi-002-valor')).toHaveTextContent('4');
    expect(screen.getByTestId('kpi-004-valor')).toHaveTextContent('R$ 49,63');
    expect(screen.getByText(/2 venda\(s\) cancelada\(s\) excluída\(s\)/i)).toBeInTheDocument();

    // KPI-003 mantém unidades separadas (un e kg)
    const kpi003 = screen.getByTestId('kpi-003-lista');
    expect(kpi003).toHaveTextContent('12 un');
    expect(kpi003).toHaveTextContent('2,25 kg');

    // Cobertura parcial explícita
    expect(
      screen.getByText(/Cobertura temporal parcial no período selecionado/i),
    ).toBeInTheDocument();

    // Situação atual de estoque e ausência de custo
    expect(screen.getByTestId('kpi-006-valor')).toHaveTextContent('1');
    expect(screen.getByTestId('kpi-007-valor')).toHaveTextContent('1');
    expect(screen.getByTestId('kpi-008-valor')).toHaveTextContent('R$ 430,00');
    expect(
      screen.getByText(/1 produto\(s\) ativo\(s\) não possuem custo unitário cadastrado/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/2 inativo\(s\) fora dos alertas/i)).toBeInTheDocument();

    // Alterna ranking de produtos para quantidade por unidade (un -> kg)
    fireEvent.click(screen.getByRole('button', { name: 'Por quantidade (unidade)' }));
    fireEvent.click(screen.getByRole('button', { name: 'kg' }));
    expect(screen.getAllByText('Queijo Coalho').length).toBeGreaterThanOrEqual(1);

    // Abre explicação do Ticket Médio (UC-011 / RF-039)
    fireEvent.click(screen.getByRole('button', { name: 'Explicar KPI-004 Ticket médio' }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('Ticket médio')).toBeInTheDocument();
    expect(
      within(dialog).getByText(/Faturamento no período ÷ Quantidade de vendas válidas/i),
    ).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Voltar ao dashboard' }));
  });

  it('valida filtro inválido, atualiza vendas para estado sem dados mantendo ticket — e mantém estoque independente', async () => {
    const harness = new DashboardHarness();
    renderDashboard(harness);

    await waitFor(() => {
      expect(screen.getByTestId('kpi-008-valor')).toHaveTextContent('R$ 430,00');
    });
    const leiturasEstoqueAntes = harness.stockReadCount;

    // Intervalo inválido: data inicial posterior à final
    fireEvent.change(screen.getByLabelText('Data inicial'), { target: { value: '2026-12-20' } });
    fireEvent.change(screen.getByLabelText('Data final'), { target: { value: '2026-12-10' } });
    fireEvent.click(screen.getByRole('button', { name: 'Aplicar período' }));

    expect(
      screen.getByText(/A data inicial não pode ser posterior à data final/i),
    ).toBeInTheDocument();

    // Período válido sem vendas
    fireEvent.change(screen.getByLabelText('Data inicial'), { target: { value: '2026-01-01' } });
    fireEvent.change(screen.getByLabelText('Data final'), { target: { value: '2026-01-10' } });
    fireEvent.click(screen.getByRole('button', { name: 'Aplicar período' }));

    await waitFor(() => {
      expect(screen.getByTestId('kpi-001-valor')).toHaveTextContent('R$ 0,00');
    });
    expect(screen.getByTestId('kpi-002-valor')).toHaveTextContent('0');
    expect(screen.getByTestId('kpi-004-valor')).toHaveTextContent('—');
    expect(screen.getByText(/Indisponível sem vendas válidas/i)).toBeInTheDocument();
    expect(
      screen.getByText(/Dados insuficientes para traçar evolução no período/i),
    ).toBeInTheDocument();

    // Estoque não foi alterado nem consultado novamente ao filtrar o período de vendas
    expect(harness.stockReadCount).toBe(leiturasEstoqueAntes);
    expect(screen.getByTestId('kpi-008-valor')).toHaveTextContent('R$ 430,00');
  });

  it('isola erro de carregamento de vendas sem bloquear indicadores atuais do estoque', async () => {
    const harness = new DashboardHarness();
    harness.failSales = true;
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    renderDashboard(harness);

    await waitFor(() => {
      expect(screen.getByText('Erro ao carregar indicadores de vendas')).toBeInTheDocument();
    });

    expect(screen.getByTestId('kpi-008-valor')).toHaveTextContent('R$ 430,00');
    expect(screen.getByTestId('kpi-006-valor')).toHaveTextContent('1');

    harness.failSales = false;
    fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));

    await waitFor(() => {
      expect(screen.getByTestId('kpi-001-valor')).toHaveTextContent('R$ 198,50');
    });

    consoleSpy.mockRestore();
  });
});
