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
import type { IInventoryRepository } from '@/modules/inventory/service/inventory.repository';
import { InventoryService } from '@/modules/inventory/service/inventory.service';
import type { Categoria, Produto } from '@/modules/products/model/product.types';
import type {
  AtualizarProdutoRepositoryPayload,
  CriarProdutoRepositoryPayload,
  IProductRepository,
} from '@/modules/products/service/product.repository';
import { ProductService } from '@/modules/products/service/product.service';
import type { ISalesRepository } from '@/modules/sales/service/sales.repository';
import { SalesService } from '@/modules/sales/service/sales.service';
import { AppError } from '@/shared/types/errors';
import { normalizarNomeCategoria } from '@/shared/utils/format';

interface MovimentacaoSimulada {
  id: string;
  produtoId: string;
  tipo: 'OPENING';
  quantidadeDelta: number;
}

interface ItemVendaHistoricoSimulado {
  vendaId: string;
  produtoId: string;
  quantidade: number;
  precoUnitarioPraticado: number;
  descontoTotal: number;
  custoUnitarioNoMomento: number | null;
}

class TransactionalCatalogHarness {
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
  public categories: Categoria[] = [];
  public products: Produto[] = [];
  public movements: MovimentacaoSimulada[] = [];
  public historicalSaleItems: ItemVendaHistoricoSimulado[] = [];
  public forceOpeningFailure = false;

  private seq = 0;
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
      listarCategorias: async () =>
        this.categories.map((c) => ({
          ...c,
          produtosVinculados: this.products.filter((p) => p.categoriaId === c.id).length,
        })),
      criarCategoria: async (nome) => {
        const norm = normalizarNomeCategoria(nome);
        if (this.categories.some((c) => c.nomeNormalizado === norm)) {
          throw new AppError(
            'DUPLICATE_CATEGORY',
            'Já existe uma categoria cadastrada com este nome no estabelecimento.',
          );
        }
        const nova: Categoria = {
          id: `cat-${this.categories.length + 1}`,
          estabelecimentoId: this.estabelecimento.id,
          nome,
          nomeNormalizado: norm,
          ativa: true,
          produtosVinculados: 0,
          criadoEm: '2026-01-01T10:00:00Z',
          atualizadoEm: '2026-01-01T10:00:00Z',
        };
        this.categories.push(nova);
        return nova;
      },
      atualizarCategoria: async (id, payload) => {
        const idx = this.categories.findIndex((c) => c.id === id);
        if (idx < 0) throw new AppError('NOT_FOUND', 'Categoria não encontrada.');
        this.categories[idx] = {
          ...this.categories[idx],
          nome: payload.nome,
          nomeNormalizado: normalizarNomeCategoria(payload.nome),
          ativa: payload.ativa,
        };
        return this.categories[idx];
      },
      alterarStatusCategoria: async (id, ativa) => {
        const idx = this.categories.findIndex((c) => c.id === id);
        if (idx < 0) throw new AppError('NOT_FOUND', 'Categoria não encontrada.');
        this.categories[idx] = { ...this.categories[idx], ativa };
        return this.categories[idx];
      },
      listarProdutos: async () =>
        this.products.map((p) => {
          const cat = this.categories.find((c) => c.id === p.categoriaId);
          const temHistorico =
            this.movements.some((m) => m.produtoId === p.id) ||
            this.historicalSaleItems.some((s) => s.produtoId === p.id);
          return {
            ...p,
            categoriaNome: cat?.nome ?? null,
            categoriaAtiva: cat?.ativa ?? null,
            temHistorico,
          };
        }),
      obterProdutoPorId: async (id) => {
        const all = await prodRepo.listarProdutos();
        return all.find((p) => p.id === id) ?? null;
      },
      criarProdutoComAbertura: async (payload: CriarProdutoRepositoryPayload) => {
        // Simula transação atômica com rollback em caso de falha na abertura
        const productsBackup = [...this.products];
        const movementsBackup = [...this.movements];
        const prevSeq = this.seq;

        try {
          this.seq += 1;
          const novo: Produto = {
            id: `prod-${this.seq}`,
            estabelecimentoId: this.estabelecimento.id,
            categoriaId: payload.categoriaId,
            categoriaNome: null,
            categoriaAtiva: null,
            codigoReferencia: `PRD-${String(this.seq).padStart(4, '0')}`,
            nome: payload.nome,
            unidadeMedida: payload.unidadeMedida,
            precoVendaAtual: payload.precoVendaAtual,
            custoUnitarioAtual: payload.custoUnitarioAtual,
            estoqueAtual: 0,
            estoqueMinimo: payload.estoqueMinimo,
            ativo: true,
            temHistorico: false,
            criadoEm: '2026-01-01T10:00:00Z',
            atualizadoEm: '2026-01-01T10:00:00Z',
          };
          this.products.push(novo);

          if (payload.quantidadeInicial > 0) {
            if (this.forceOpeningFailure) {
              throw new AppError('UNKNOWN_ERROR', 'Falha simulada na movimentação de abertura.');
            }
            this.movements.push({
              id: `mov-${this.movements.length + 1}`,
              produtoId: novo.id,
              tipo: 'OPENING',
              quantidadeDelta: payload.quantidadeInicial,
            });
            novo.estoqueAtual = payload.quantidadeInicial;
            novo.temHistorico = true;
          }

          return (await prodRepo.obterProdutoPorId(novo.id))!;
        } catch (err) {
          this.products = productsBackup;
          this.movements = movementsBackup;
          this.seq = prevSeq;
          throw err;
        }
      },
      atualizarProduto: async (id, payload: AtualizarProdutoRepositoryPayload) => {
        const idx = this.products.findIndex((p) => p.id === id);
        if (idx < 0) throw new AppError('NOT_FOUND', 'Produto não encontrado.');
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
        return (await prodRepo.obterProdutoPorId(id))!;
      },
      alterarStatusProduto: async (id, ativo) => {
        const idx = this.products.findIndex((p) => p.id === id);
        if (idx < 0) throw new AppError('NOT_FOUND', 'Produto não encontrado.');
        this.products[idx] = { ...this.products[idx], ativo };
        return (await prodRepo.obterProdutoPorId(id))!;
      },
    };

    const inventoryRepo: IInventoryRepository = {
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
      inventoryService: new InventoryService(inventoryRepo),
      salesService: new SalesService(salesRepo, inventoryRepo),
      importExportService: new ImportExportService(importExportRepo, prodRepo, inventoryRepo),
      dashboardService: new DashboardService(dashboardRepo),
      analyticsService: new AnalyticsService(analyticsRepo),
    };
  }
}

function renderApp(harness: TransactionalCatalogHarness, initialPath: string) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <AppProviders services={harness.createServices()} queryClient={queryClient}>
        <AppRouter />
      </AppProviders>
    </MemoryRouter>,
  );
}

describe('Fluxos integrados de Categorias e Produtos (MOD-001)', () => {
  it('gerencia categorias: cria, bloqueia duplicidade normalizada e desativa preservando produtos vinculados', async () => {
    const harness = new TransactionalCatalogHarness();
    renderApp(harness, '/categorias');

    expect(await screen.findByRole('heading', { name: 'Categorias' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Nova categoria' }));
    const dialog = screen.getByRole('dialog');
    fireEvent.input(within(dialog).getByLabelText('Nome da categoria'), {
      target: { value: 'Bebidas' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cadastrar categoria' }));

    expect(await screen.findByText('Bebidas')).toBeInTheDocument();

    // Tenta cadastrar duplicidade com espaços e maiúsculas
    fireEvent.click(screen.getByRole('button', { name: 'Nova categoria' }));
    const dialogDup = screen.getByRole('dialog');
    fireEvent.input(within(dialogDup).getByLabelText('Nome da categoria'), {
      target: { value: '  BEBIDAS  ' },
    });
    fireEvent.click(within(dialogDup).getByRole('button', { name: 'Cadastrar categoria' }));

    expect(
      await within(dialogDup).findByText(
        'Já existe uma categoria cadastrada com este nome no estabelecimento.',
      ),
    ).toBeInTheDocument();
    fireEvent.click(within(dialogDup).getByRole('button', { name: 'Cancelar' }));

    // Vincula produto diretamente no repositório para verificar proteção e desativação
    harness.products.push({
      id: 'prod-vinculado',
      estabelecimentoId: 'est-1',
      categoriaId: harness.categories[0].id,
      categoriaNome: 'Bebidas',
      categoriaAtiva: true,
      codigoReferencia: 'PRD-0001',
      nome: 'Guaraná 2L',
      unidadeMedida: 'un',
      precoVendaAtual: 9.5,
      custoUnitarioAtual: 5,
      estoqueAtual: 0,
      estoqueMinimo: 2,
      ativo: true,
      temHistorico: false,
      criadoEm: '2026-01-01T10:00:00Z',
      atualizadoEm: '2026-01-01T10:00:00Z',
    });

    fireEvent.click(screen.getByRole('button', { name: 'Desativar categoria Bebidas' }));

    await waitFor(() => {
      expect(harness.categories[0].ativa).toBe(false);
    });
    expect(harness.products[0].categoriaId).toBe(harness.categories[0].id);
  });

  it('cadastra produto sem e com saldo inicial, reverte em caso de falha e preserva histórico de venda após edição/desativação', async () => {
    const harness = new TransactionalCatalogHarness();
    harness.categories.push({
      id: 'cat-1',
      estabelecimentoId: 'est-1',
      nome: 'Mercearia',
      nomeNormalizado: 'mercearia',
      ativa: true,
      produtosVinculados: 0,
      criadoEm: '2026-01-01T10:00:00Z',
      atualizadoEm: '2026-01-01T10:00:00Z',
    });

    renderApp(harness, '/produtos');

    expect(await screen.findByRole('heading', { name: 'Produtos' })).toBeInTheDocument();

    // 1. Produto sem saldo inicial (0) -> sem movimentação OPENING
    fireEvent.click(screen.getByRole('button', { name: 'Novo produto' }));
    let dialog = screen.getByRole('dialog');
    fireEvent.input(within(dialog).getByLabelText('Nome do produto'), {
      target: { value: 'Arroz Branco 1kg' },
    });
    fireEvent.change(within(dialog).getByLabelText('Categoria (opcional)'), {
      target: { value: 'cat-1' },
    });
    fireEvent.input(within(dialog).getByLabelText('Preço de venda atual (R$)'), {
      target: { value: '6,90' },
    });
    fireEvent.input(within(dialog).getByLabelText('Custo unitário atual (R$, opcional)'), {
      target: { value: '4,20' },
    });
    fireEvent.input(within(dialog).getByLabelText('Estoque mínimo (un)'), {
      target: { value: '5' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cadastrar produto' }));

    expect(await screen.findByText('Arroz Branco 1kg')).toBeInTheDocument();
    expect(screen.getByText('PRD-0001')).toBeInTheDocument();
    expect(harness.movements).toHaveLength(0);
    expect(harness.products[0].estoqueAtual).toBe(0);

    // 2. Produto com saldo inicial fracionável (kg) -> movimentação OPENING atômica
    fireEvent.click(screen.getByRole('button', { name: 'Novo produto' }));
    dialog = screen.getByRole('dialog');
    fireEvent.input(within(dialog).getByLabelText('Nome do produto'), {
      target: { value: 'Café Moído' },
    });
    fireEvent.change(within(dialog).getByLabelText('Unidade de medida'), {
      target: { value: 'kg' },
    });
    fireEvent.input(within(dialog).getByLabelText('Preço de venda atual (R$)'), {
      target: { value: '32,50' },
    });
    fireEvent.input(within(dialog).getByLabelText('Estoque mínimo (kg)'), {
      target: { value: '2,5' },
    });
    fireEvent.input(within(dialog).getByLabelText('Quantidade inicial opcional (kg)'), {
      target: { value: '12,750' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cadastrar produto' }));

    expect(await screen.findByText('Café Moído')).toBeInTheDocument();
    expect(screen.getByText('PRD-0002')).toBeInTheDocument();
    expect(harness.movements).toHaveLength(1);
    expect(harness.movements[0].tipo).toBe('OPENING');
    expect(harness.movements[0].quantidadeDelta).toBe(12.75);
    expect(harness.products[1].estoqueAtual).toBe(12.75);

    // 3. Simula falha atômica na abertura -> nenhum produto órfão permanece
    harness.forceOpeningFailure = true;
    fireEvent.click(screen.getByRole('button', { name: 'Novo produto' }));
    dialog = screen.getByRole('dialog');
    fireEvent.input(within(dialog).getByLabelText('Nome do produto'), {
      target: { value: 'Produto Que Falha' },
    });
    fireEvent.input(within(dialog).getByLabelText('Preço de venda atual (R$)'), {
      target: { value: '10,00' },
    });
    fireEvent.input(within(dialog).getByLabelText('Quantidade inicial opcional (un)'), {
      target: { value: '3' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cadastrar produto' }));

    expect(
      await within(dialog).findByText('Falha simulada na movimentação de abertura.'),
    ).toBeInTheDocument();
    expect(harness.products).toHaveLength(2);
    expect(harness.movements).toHaveLength(1);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    harness.forceOpeningFailure = false;

    // 4. Produto com movimentação OPENING (Café Moído) deve bloquear alteração da unidade
    fireEvent.click(screen.getByRole('button', { name: 'Editar produto Café Moído' }));
    const editCafeDialog = screen.getByRole('dialog');
    expect(within(editCafeDialog).getByLabelText('Unidade de medida')).toBeDisabled();
    fireEvent.click(within(editCafeDialog).getByRole('button', { name: 'Cancelar' }));

    // 5. Registra venda histórica simulada para PRD-0001 (Arroz) e edita preço/custo na UI
    harness.historicalSaleItems.push({
      vendaId: 'venda-hist-1',
      produtoId: harness.products[0].id,
      quantidade: 2,
      precoUnitarioPraticado: 6.9,
      descontoTotal: 0.4,
      custoUnitarioNoMomento: 4.2,
    });

    fireEvent.click(screen.getByRole('button', { name: 'Editar produto Arroz Branco 1kg' }));
    const editDialog = screen.getByRole('dialog');

    fireEvent.input(within(editDialog).getByLabelText('Preço de venda atual (R$)'), {
      target: { value: '8,50' },
    });
    fireEvent.input(within(editDialog).getByLabelText('Custo unitário atual (R$, opcional)'), {
      target: { value: '5,10' },
    });
    fireEvent.click(within(editDialog).getByRole('button', { name: 'Salvar alterações' }));

    await waitFor(() => {
      expect(harness.products[0].precoVendaAtual).toBe(8.5);
      expect(harness.products[0].custoUnitarioAtual).toBe(5.1);
    });

    // Snapshot histórico permanece inalterado
    expect(harness.historicalSaleItems[0]).toEqual({
      vendaId: 'venda-hist-1',
      produtoId: harness.products[0].id,
      quantidade: 2,
      precoUnitarioPraticado: 6.9,
      descontoTotal: 0.4,
      custoUnitarioNoMomento: 4.2,
    });

    // Desativar produto preserva cadastro e histórico
    fireEvent.click(screen.getByRole('button', { name: 'Desativar produto Arroz Branco 1kg' }));
    await waitFor(() => {
      expect(harness.products[0].ativo).toBe(false);
    });
    expect(harness.historicalSaleItems).toHaveLength(1);

    // Pesquisa sobre dados persistidos filtra corretamente
    fireEvent.input(screen.getByLabelText('Pesquisar'), {
      target: { value: 'PRD-0002' },
    });
    await waitFor(() => {
      expect(screen.getByText('Café Moído')).toBeInTheDocument();
      expect(screen.queryByText('Arroz Branco 1kg')).not.toBeInTheDocument();
    });
  });
});
