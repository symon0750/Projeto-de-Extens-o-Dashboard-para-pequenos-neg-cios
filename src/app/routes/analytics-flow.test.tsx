import { QueryClient } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { AppProviders } from '@/app/providers/AppProviders';
import type { AppServices } from '@/app/providers/ServiceContainerContext';
import { AppRouter } from '@/app/routes/AppRouter';
import type {
  AgregadoDiarioProduto,
  BaseAnaliseEstatistica,
  DiaCalendarioAnalise,
  OpcoesFiltroAnalise,
} from '@/modules/analytics/model/analytics.types';
import type {
  ConsultarBaseAnaliseParams,
  IAnalyticsRepository,
} from '@/modules/analytics/service/analytics.repository';
import { AnalyticsService } from '@/modules/analytics/service/analytics.service';
import type { AuthSessionState, AuthUser, SignUpOutcome } from '@/modules/auth/model/auth.types';
import type { IAuthRepository } from '@/modules/auth/service/auth.repository';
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
import type { IProductRepository } from '@/modules/products/service/product.repository';
import { ProductService } from '@/modules/products/service/product.service';
import type { ISalesRepository } from '@/modules/sales/service/sales.repository';
import { SalesService } from '@/modules/sales/service/sales.service';

const PROD_CAFE_ID = '11111111-1111-4111-8111-111111111111';
const PROD_QUEIJO_ID = '22222222-2222-4222-8222-222222222222';
const PROD_SUCO_ID = '33333333-3333-4333-8333-333333333333';
const CAT_BEBIDAS_ID = '44444444-4444-4444-8444-444444444444';
const CAT_LATICINIOS_ID = '55555555-5555-4555-8555-555555555555';

function enumerarDatasISO(inicio: string, fim: string): string[] {
  const [y1, m1, d1] = inicio.split('-').map(Number);
  const [y2, m2, d2] = fim.split('-').map(Number);
  const cur = new Date(Date.UTC(y1, m1 - 1, d1));
  const end = new Date(Date.UTC(y2, m2 - 1, d2));
  const out: string[] = [];
  while (cur.getTime() <= end.getTime()) {
    out.push(cur.toISOString().slice(0, 10));
    cur.setUTCDate(cur.getUTCDate() + 1);
  }
  return out;
}

class AnalyticsHarness {
  public user: AuthUser = {
    id: 'user-analytics-1',
    email: 'analise@exemplo.com',
    emailConfirmedAt: '2026-01-01T00:00:00Z',
  };
  public estabelecimento: Estabelecimento = {
    id: 'est-analytics-1',
    ownerUserId: 'user-analytics-1',
    nome: 'Mercearia Estatística',
    moeda: 'BRL',
    fusoHorario: 'America/Fortaleza',
    coberturaVendasManuaisDesde: '2026-11-15',
    criadoEm: '2026-01-01T10:00:00Z',
    atualizadoEm: '2026-01-01T10:00:00Z',
  };
  public dias: DiaFuncionamento[] = [];
  public callsBase: ConsultarBaseAnaliseParams[] = [];

  private opcoes: OpcoesFiltroAnalise = {
    categorias: [
      { id: CAT_BEBIDAS_ID, nome: 'Bebidas', ativo: true },
      { id: CAT_LATICINIOS_ID, nome: 'Laticínios', ativo: true },
    ],
    produtos: [
      {
        id: PROD_CAFE_ID,
        codigoReferencia: 'PRD-0001',
        nome: 'Café Especial',
        categoriaId: CAT_BEBIDAS_ID,
        categoriaNome: 'Bebidas',
        unidadeMedida: 'un',
        ativo: true,
        temHistoricoVendas: true,
      },
      {
        id: PROD_QUEIJO_ID,
        codigoReferencia: 'PRD-0002',
        nome: 'Queijo Coalho',
        categoriaId: CAT_LATICINIOS_ID,
        categoriaNome: 'Laticínios',
        unidadeMedida: 'kg',
        ativo: true,
        temHistoricoVendas: true,
      },
      {
        id: PROD_SUCO_ID,
        codigoReferencia: 'PRD-0003',
        nome: 'Suco Legado',
        categoriaId: CAT_BEBIDAS_ID,
        categoriaNome: 'Bebidas',
        unidadeMedida: 'un',
        ativo: false,
        temHistoricoVendas: true,
      },
    ],
  };

  private todosAgregados: AgregadoDiarioProduto[] = [
    // Semana 1 (2026-11-16..2026-11-21) e datas posteriores com cobertura + importação
    {
      dataDia: '2026-11-12',
      produtoId: PROD_SUCO_ID,
      quantidade: 4,
      faturamento: 40,
      vendasDistintas: 1,
      itensCount: 1,
    },
    {
      dataDia: '2026-11-16',
      produtoId: PROD_CAFE_ID,
      quantidade: 2,
      faturamento: 20,
      vendasDistintas: 1,
      itensCount: 1,
    },
    {
      dataDia: '2026-11-17',
      produtoId: PROD_CAFE_ID,
      quantidade: 4,
      faturamento: 36,
      vendasDistintas: 2,
      itensCount: 2,
    },
    {
      dataDia: '2026-11-18',
      produtoId: PROD_CAFE_ID,
      quantidade: 4,
      faturamento: 40,
      vendasDistintas: 1,
      itensCount: 1,
    },
    {
      dataDia: '2026-11-19',
      produtoId: PROD_CAFE_ID,
      quantidade: 6,
      faturamento: 60,
      vendasDistintas: 2,
      itensCount: 2,
    },
    {
      dataDia: '2026-11-20',
      produtoId: PROD_CAFE_ID,
      quantidade: 8,
      faturamento: 80,
      vendasDistintas: 2,
      itensCount: 2,
    },
    // 2026-11-21 é operacional coberto sem vendas -> zero confirmado para Café
    // 2026-11-22 é domingo (não funciona) -> nunca vira zero
    {
      dataDia: '2026-11-23',
      produtoId: PROD_CAFE_ID,
      quantidade: 10,
      faturamento: 100,
      vendasDistintas: 3,
      itensCount: 3,
    },
    {
      dataDia: '2026-11-16',
      produtoId: PROD_QUEIJO_ID,
      quantidade: 1.5,
      faturamento: 60,
      vendasDistintas: 1,
      itensCount: 1,
    },
    {
      dataDia: '2026-11-18',
      produtoId: PROD_QUEIJO_ID,
      quantidade: 2.0,
      faturamento: 80,
      vendasDistintas: 1,
      itensCount: 1,
    },
  ];

  private buildBase(params: ConsultarBaseAnaliseParams): BaseAnaliseEstatistica {
    const datas = enumerarDatasISO(params.dataInicio, params.dataFim);
    const produtosFiltrados = this.opcoes.produtos
      .filter((p) => {
        if (params.semCategoria) return p.categoriaId === null;
        if (params.categoriaId) return p.categoriaId === params.categoriaId;
        return true;
      })
      .filter((p) => !params.produtoIds || params.produtoIds.includes(p.id))
      .map((p) => ({
        id: p.id,
        codigoReferencia: p.codigoReferencia,
        nome: p.nome,
        categoriaId: p.categoriaId,
        categoriaNome: p.categoriaNome,
        unidadeMedida: p.unidadeMedida,
        ativo: p.ativo,
      }));

    const prodIdsSet = new Set(produtosFiltrados.map((p) => p.id));

    const diasCalendario: DiaCalendarioAnalise[] = datas.map((d) => {
      const dow = new Date(`${d}T12:00:00Z`).getUTCDay();
      const funciona = dow === 0 ? false : true; // Domingo não funciona
      const cobertoManual = d >= '2026-11-15';
      const cobertoImport = d >= '2026-11-10' && d <= '2026-11-13';
      return {
        dataDia: d,
        diaSemana: dow,
        noFuturo: false,
        funciona,
        cobertoManual,
        cobertoImport,
        diaCoberto: cobertoManual || cobertoImport,
      };
    });

    const agregados = this.todosAgregados.filter(
      (a) =>
        a.dataDia >= params.dataInicio &&
        a.dataDia <= params.dataFim &&
        prodIdsSet.has(a.produtoId),
    );

    const vendasValidasRecorte = agregados.reduce((acc, a) => acc + a.vendasDistintas, 0);
    const vendasImportadasRecorte = agregados
      .filter((a) => a.dataDia <= '2026-11-13')
      .reduce((acc, a) => acc + a.vendasDistintas, 0);

    return {
      periodo: {
        dataInicio: params.dataInicio,
        dataFim: params.dataFim,
        hojeFortaleza: '2026-12-10',
        fusoHorario: 'America/Fortaleza',
        moeda: 'BRL',
        coberturaManualDesde: '2026-11-15',
      },
      resumoVendas: {
        vendasValidasPeriodo: vendasValidasRecorte,
        vendasValidasRecorte,
        vendasManuaisRecorte: vendasValidasRecorte - vendasImportadasRecorte,
        vendasImportadasRecorte,
        vendasCanceladasPeriodo: 2,
      },
      produtos: produtosFiltrados,
      diasCalendario,
      agregadosDiarios: agregados,
      lotesHistoricos: [
        {
          id: 'lote-1',
          nomeArquivo: 'vendas_nov_2026.xlsx',
          periodoCobertoInicio: '2026-11-10',
          periodoCobertoFim: '2026-11-13',
          historicoCompleto: true,
        },
      ],
    };
  }

  createServices(): AppServices {
    const authRepo: IAuthRepository = {
      getSessionState: async (): Promise<AuthSessionState> => ({
        status: 'authenticated',
        user: this.user,
      }),
      onAuthStateChange: () => () => undefined,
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
      obterOpcoesFiltro: async () => this.opcoes,
      obterBaseAnalise: async (params) => {
        this.callsBase.push(params);
        return this.buildBase(params);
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

function renderAnalytics(harness: AnalyticsHarness) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <MemoryRouter initialEntries={['/analise-estatistica']}>
      <AppProviders services={harness.createServices()} queryClient={queryClient}>
        <AppRouter />
      </AppProviders>
    </MemoryRouter>,
  );
}

describe('Fluxos integrados de Análise Estatística e Temporal (MOD-006 — UC-010 e UC-011)', () => {
  it('explora todos os produtos, alterna para quantidade com unidades separadas, aplica período personalizado e abre explicação UC-011', async () => {
    const harness = new AnalyticsHarness();
    renderAnalytics(harness);

    expect(
      await screen.findByRole('heading', { name: 'Análise estatística e temporal' }),
    ).toBeInTheDocument();

    // Carrega faturamento agregado inicial (exclui canceladas, identifica cobertura e importados)
    await waitFor(() => {
      expect(screen.getByText(/Faturamento líquido \(comparável em BRL\)/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/2 cancelada\(s\) excluída\(s\)/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Não funciona/i).length).toBeGreaterThanOrEqual(1);

    // Garante que técnicas fora do MVP não estão presentes na interface
    expect(screen.queryByText(/Correlação de Pearson/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Qui-quadrado/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Assimetria/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Curtose/i)).not.toBeInTheDocument();

    // Troca variável para Quantidade vendida: separa un e kg sem somar unidades incompatíveis
    fireEvent.click(screen.getByRole('button', { name: 'Quantidade vendida' }));

    await waitFor(() => {
      expect(screen.getByText(/Quantidade vendida — unidade un/i)).toBeInTheDocument();
      expect(screen.getByText(/Queijo Coalho · Quantidade vendida \(kg\)/i)).toBeInTheDocument();
    });
    expect(
      screen.getByText(/Unidades incompatíveis separadas em blocos independentes/i),
    ).toBeInTheDocument();

    // Seleciona um único produto e muda para Preço efetivo praticado
    fireEvent.click(screen.getByRole('button', { name: 'Um produto' }));
    fireEvent.change(screen.getByLabelText('Produto selecionado'), {
      target: { value: PROD_CAFE_ID },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Preço efetivo praticado' }));

    await waitFor(() => {
      expect(screen.getByText(/Café Especial · Preço efetivo \(R\$\/un\)/i)).toBeInTheDocument();
    });

    // Valida filtro de data inválido antes de submeter
    fireEvent.change(screen.getByLabelText('Data inicial'), { target: { value: '2026-11-25' } });
    fireEvent.change(screen.getByLabelText('Data final'), { target: { value: '2026-11-15' } });
    fireEvent.click(screen.getByRole('button', { name: 'Aplicar análise' }));
    expect(
      screen.getByText(/A data inicial não pode ser posterior à data final/i),
    ).toBeInTheDocument();

    // Aplica período válido incluindo dia sem cobertura (14/11), importado (12/11), zero (21/11) e domingo não operacional (22/11)
    fireEvent.change(screen.getByLabelText('Data inicial'), { target: { value: '2026-11-10' } });
    fireEvent.change(screen.getByLabelText('Data final'), { target: { value: '2026-11-24' } });
    fireEvent.click(screen.getByRole('button', { name: 'Aplicar análise' }));

    await waitFor(() => {
      expect(screen.getByText(/Estatística descritiva — Café Especial/i)).toBeInTheDocument();
    });

    // Troca agrupamento para Semanal e depois compara vários produtos incluindo produto inativo histórico
    fireEvent.click(screen.getByRole('button', { name: 'Semanal' }));
    await waitFor(() => {
      expect(screen.getByText(/Semanal · n =/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Vários produtos' }));
    fireEvent.click(screen.getByRole('button', { name: 'Selecionar todos visíveis' }));

    await waitFor(() => {
      expect(screen.getByText(/Preço efetivo praticado — unidade un/i)).toBeInTheDocument();
    });

    // Abre explicação estatística UC-011 para Quartis R-7 e fecha
    const btnQuartis = screen.getAllByRole('button', { name: 'Explicação dos quartis R-7' })[0];
    fireEvent.click(btnQuartis);
    const dialog = screen.getByRole('dialog');
    expect(
      within(dialog).getByRole('heading', { name: 'Quartis (Método R-7) e IIQ' }),
    ).toBeInTheDocument();
    expect(within(dialog).getByText(/Índice h = \(n − 1\) × p/i)).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Voltar à análise' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
