import { QueryClient } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { AppProviders } from '@/app/providers/AppProviders';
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
  DiaSemanaCodigo,
  Estabelecimento,
} from '@/modules/establishment/model/establishment.types';
import type {
  IEstablishmentRepository,
  OnboardingPayload,
  SalvarFuncionamentoPayload,
} from '@/modules/establishment/service/establishment.repository';
import { EstablishmentService } from '@/modules/establishment/service/establishment.service';
import type { IImportExportRepository } from '@/modules/imports-exports/service/import-export.repository';
import { ImportExportService } from '@/modules/imports-exports/service/import-export.service';
import type { IInventoryRepository } from '@/modules/inventory/service/inventory.repository';
import { InventoryService } from '@/modules/inventory/service/inventory.service';
import type { IProductRepository } from '@/modules/products/service/product.repository';
import { ProductService } from '@/modules/products/service/product.service';
import type { ISalesRepository } from '@/modules/sales/service/sales.repository';
import { SalesService } from '@/modules/sales/service/sales.service';

class InMemoryHarness {
  public currentUser: AuthUser | null = null;
  public estabelecimento: Estabelecimento | null = null;
  public dias: DiaFuncionamento[] = [];
  private listeners = new Set<AuthStateChangeCallback>();

  setAuthenticatedUser(user: AuthUser | null) {
    this.currentUser = user;
    const state: AuthSessionState = user
      ? { status: 'authenticated', user }
      : { status: 'unauthenticated', user: null };
    for (const cb of this.listeners) {
      cb(state);
    }
  }

  createAuthRepository(): IAuthRepository {
    return {
      getSessionState: async () =>
        this.currentUser
          ? { status: 'authenticated', user: this.currentUser }
          : { status: 'unauthenticated', user: null },
      onAuthStateChange: (cb) => {
        this.listeners.add(cb);
        return () => {
          this.listeners.delete(cb);
        };
      },
      signInWithPassword: async (email) => {
        const user: AuthUser = {
          id: 'user-123',
          email,
          emailConfirmedAt: '2026-01-01T00:00:00Z',
        };
        this.setAuthenticatedUser(user);
        return user;
      },
      signUpWithPassword: async (email): Promise<SignUpOutcome> => {
        const user: AuthUser = {
          id: 'user-123',
          email,
          emailConfirmedAt: '2026-01-01T00:00:00Z',
        };
        this.setAuthenticatedUser(user);
        return { user, requiresEmailConfirmation: false };
      },
      resendConfirmationEmail: async () => undefined,
      signOut: async () => {
        this.setAuthenticatedUser(null);
      },
      requestPasswordReset: async () => undefined,
      updatePassword: async () => {
        if (!this.currentUser) throw new Error('Sem sessão');
        return this.currentUser;
      },
    };
  }

  createEstablishmentRepository(): IEstablishmentRepository {
    return {
      getEstabelecimentoDoUsuario: async () => this.estabelecimento,
      getDiasFuncionamentoDoUsuario: async () => [...this.dias],
      onboardingEstabelecimento: async (payload: OnboardingPayload) => {
        if (!this.currentUser) throw new Error('Não autenticado');
        if (this.estabelecimento) return this.estabelecimento;

        this.estabelecimento = {
          id: 'est-123',
          ownerUserId: this.currentUser.id,
          nome: payload.nome,
          moeda: 'BRL',
          fusoHorario: 'America/Fortaleza',
          coberturaVendasManuaisDesde: payload.coberturaVendasManuaisDesde,
          criadoEm: '2026-01-01T10:00:00Z',
          atualizadoEm: '2026-01-01T10:00:00Z',
        };

        if (payload.diasAtivos && payload.vigenteDesde) {
          this.dias = ([0, 1, 2, 3, 4, 5, 6] as DiaSemanaCodigo[]).map((d) => ({
            id: `dia-${d}`,
            estabelecimentoId: 'est-123',
            diaSemana: d,
            ativo: payload.diasAtivos?.includes(d) ?? false,
            vigenteDesde: payload.vigenteDesde!,
            vigenteAte: null,
            criadoEm: '2026-01-01T10:00:00Z',
          }));
        }

        return this.estabelecimento;
      },
      atualizarDadosBasicos: async (nome: string) => {
        if (!this.estabelecimento) throw new Error('Sem estabelecimento');
        this.estabelecimento = { ...this.estabelecimento, nome };
        return this.estabelecimento;
      },
      atualizarCoberturaManual: async (cobertura: string | null) => {
        if (!this.estabelecimento) throw new Error('Sem estabelecimento');
        this.estabelecimento = {
          ...this.estabelecimento,
          coberturaVendasManuaisDesde: cobertura,
        };
        return this.estabelecimento;
      },
      salvarConfiguracaoFuncionamento: async (payload: SalvarFuncionamentoPayload) => {
        const novos = ([0, 1, 2, 3, 4, 5, 6] as DiaSemanaCodigo[]).map((d) => ({
          id: `dia-${payload.vigenteDesde}-${d}`,
          estabelecimentoId: 'est-123',
          diaSemana: d,
          ativo: payload.diasAtivos.includes(d),
          vigenteDesde: payload.vigenteDesde,
          vigenteAte: null,
          criadoEm: '2026-02-01T10:00:00Z',
        }));
        this.dias = [...novos, ...this.dias];
        return novos;
      },
    };
  }
}

function createEmptyProductRepository(): IProductRepository {
  return {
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
}

function createEmptyInventoryRepository(): IInventoryRepository {
  return {
    listarSaldos: async () => [],
    listarMovimentacoes: async () => [],
    registrarMovimentacaoManual: async () => {
      throw new Error('Not used');
    },
    verificarDisponibilidadeParaVenda: async (produtoId) => ({
      disponivel: false,
      produtoId,
      ativo: false,
      unidadeMedida: 'un',
      estoqueAtual: 0,
      motivo: 'Not used',
    }),
  };
}

function createEmptySalesRepository(): ISalesRepository {
  return {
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
}

function createEmptyImportExportRepository(): IImportExportRepository {
  return {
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
}

function renderWithRouter(harness: InMemoryHarness, initialPath: string) {
  const productRepo = createEmptyProductRepository();
  const inventoryRepo = createEmptyInventoryRepository();
  const emptyDashboardRepo: IDashboardRepository = {
    obterResumoVendas: async () => {
      throw new Error('Not used');
    },
    obterSituacaoEstoqueAtual: async () => {
      throw new Error('Not used');
    },
  };
  const emptyAnalyticsRepo: IAnalyticsRepository = {
    obterOpcoesFiltro: async () => ({ categorias: [], produtos: [] }),
    obterBaseAnalise: async () => {
      throw new Error('Not used');
    },
  };
  const services = {
    authService: new AuthService(harness.createAuthRepository()),
    establishmentService: new EstablishmentService(harness.createEstablishmentRepository()),
    productService: new ProductService(productRepo),
    inventoryService: new InventoryService(inventoryRepo),
    salesService: new SalesService(createEmptySalesRepository(), inventoryRepo),
    importExportService: new ImportExportService(
      createEmptyImportExportRepository(),
      productRepo,
      inventoryRepo,
    ),
    dashboardService: new DashboardService(emptyDashboardRepo),
    analyticsService: new AnalyticsService(emptyAnalyticsRepo),
  };
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <AppProviders services={services} queryClient={queryClient}>
        <AppRouter />
      </AppProviders>
    </MemoryRouter>,
  );
}

describe('Fluxos de rotas, onboarding retomável e configurações (MOD-000)', () => {
  it('redireciona usuário não autenticado de /inicio para /entrar', async () => {
    const harness = new InMemoryHarness();
    renderWithRouter(harness, '/inicio');

    expect(await screen.findByText('Entrar na plataforma')).toBeInTheDocument();
  });

  it('redireciona usuário autenticado sem estabelecimento para /onboarding e conclui cadastro retomável', async () => {
    const harness = new InMemoryHarness();
    harness.setAuthenticatedUser({
      id: 'user-123',
      email: 'loja@exemplo.com',
      emailConfirmedAt: '2026-01-01T00:00:00Z',
    });

    renderWithRouter(harness, '/inicio');

    expect(await screen.findByText('Cadastre o seu estabelecimento')).toBeInTheDocument();

    const nomeInput = screen.getByLabelText('Nome do estabelecimento');
    fireEvent.input(nomeInput, { target: { value: 'Mercadinho São José' } });

    fireEvent.click(screen.getByRole('button', { name: 'Concluir configuração inicial' }));

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { level: 1, name: 'Mercadinho São José' }),
      ).toBeInTheDocument();
    });

    expect(
      screen.getByText('MOD-000 · Fundação, autenticação e estabelecimento'),
    ).toBeInTheDocument();
    expect(screen.getByText('MOD-001 · Produtos e categorias')).toBeInTheDocument();
  });

  it('permite atualizar dados básicos do estabelecimento em /configuracoes e encerrar sessão', async () => {
    const harness = new InMemoryHarness();
    harness.setAuthenticatedUser({
      id: 'user-123',
      email: 'loja@exemplo.com',
      emailConfirmedAt: '2026-01-01T00:00:00Z',
    });
    harness.estabelecimento = {
      id: 'est-123',
      ownerUserId: 'user-123',
      nome: 'Mercadinho Original',
      moeda: 'BRL',
      fusoHorario: 'America/Fortaleza',
      coberturaVendasManuaisDesde: null,
      criadoEm: '2026-01-01T10:00:00Z',
      atualizadoEm: '2026-01-01T10:00:00Z',
    };

    renderWithRouter(harness, '/configuracoes');

    const nomeInput = await screen.findByLabelText('Nome do estabelecimento');
    fireEvent.input(nomeInput, { target: { value: 'Mercadinho Atualizado' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar dados básicos' }));

    await waitFor(() => {
      expect(harness.estabelecimento?.nome).toBe('Mercadinho Atualizado');
    });

    const sairButtons = screen.getAllByRole('button', { name: /Sair/i });
    fireEvent.click(sairButtons[0]);

    expect(await screen.findByText('Entrar na plataforma')).toBeInTheDocument();
  });
});
