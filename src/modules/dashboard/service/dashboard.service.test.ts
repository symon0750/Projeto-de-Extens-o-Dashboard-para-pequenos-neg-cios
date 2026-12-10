import { describe, expect, it, vi } from 'vitest';
import type {
  DashboardEstoqueAtual,
  DashboardVendasResumo,
} from '@/modules/dashboard/model/dashboard.types';
import type { IDashboardRepository } from '@/modules/dashboard/service/dashboard.repository';
import { DashboardService } from '@/modules/dashboard/service/dashboard.service';
import { AppError } from '@/shared/types/errors';

const mockVendas: DashboardVendasResumo = {
  periodo: {
    dataInicio: '2026-11-11',
    dataFim: '2026-12-10',
    granularidade: 'DAY',
    fusoHorario: 'America/Fortaleza',
    moeda: 'BRL',
  },
  resumo: {
    faturamentoTotal: 150,
    quantidadeVendas: 3,
    ticketMedio: 50,
    vendasManuaisValidas: 2,
    vendasImportadasValidas: 1,
    vendasCanceladasPeriodo: 1,
  },
  quantidadesPorUnidade: [],
  rankingProdutos: [],
  desempenhoCategorias: [],
  serieTemporal: [],
  cobertura: {
    diasNoPeriodo: 30,
    diasAteHoje: 30,
    diasSemProgramacao: 0,
    diasFuncionamento: 25,
    diasFuncionamentoCobertos: 25,
    diasCobertos: 30,
    diasSemCobertura: 0,
    coberturaManualDesde: '2026-01-01',
    lotesCompletosNoPeriodo: 0,
    temCoberturaCompleta: true,
    temCoberturaParcial: false,
  },
};

const mockEstoque: DashboardEstoqueAtual = {
  resumo: {
    totalProdutosAtivos: 4,
    totalProdutosInativos: 1,
    produtosEstoqueBaixo: 1,
    produtosSemEstoque: 1,
    produtosEstoqueNormal: 2,
    produtosComCusto: 3,
    produtosSemCusto: 1,
    produtosComSaldoSemCusto: 1,
    valorEstimadoEstoque: 210,
  },
  alertasReposicao: [],
};

describe('DashboardService (MOD-005)', () => {
  it('rejeita intervalo com data inicial posterior à final antes de consultar o repositório', async () => {
    const repo: IDashboardRepository = {
      obterResumoVendas: vi.fn().mockResolvedValue(mockVendas),
      obterSituacaoEstoqueAtual: vi.fn().mockResolvedValue(mockEstoque),
    };
    const service = new DashboardService(repo);

    await expect(
      service.obterIndicadoresVendas({
        dataInicio: '2026-12-15',
        dataFim: '2026-12-10',
        granularidadePreferida: 'AUTO',
      }),
    ).rejects.toBeInstanceOf(AppError);

    expect(repo.obterResumoVendas).not.toHaveBeenCalled();
  });

  it('resolve granularidade automática e delega leitura agregada ao repositório', async () => {
    const repo: IDashboardRepository = {
      obterResumoVendas: vi.fn().mockResolvedValue(mockVendas),
      obterSituacaoEstoqueAtual: vi.fn().mockResolvedValue(mockEstoque),
    };
    const service = new DashboardService(repo);

    await service.obterIndicadoresVendas({
      dataInicio: '2026-09-01',
      dataFim: '2026-12-10',
      granularidadePreferida: 'AUTO',
    });

    expect(repo.obterResumoVendas).toHaveBeenCalledWith({
      dataInicio: '2026-09-01',
      dataFim: '2026-12-10',
      granularidade: 'WEEK',
    });
  });

  it('disponibiliza definições e fórmulas normativas para KPI-001 a KPI-008 (UC-011)', () => {
    const repo: IDashboardRepository = {
      obterResumoVendas: vi.fn(),
      obterSituacaoEstoqueAtual: vi.fn(),
    };
    const service = new DashboardService(repo);

    const kpis = service.listarExplicacoesKpis();
    expect(kpis).toHaveLength(8);
    expect(service.obterExplicacaoKpi('KPI-004').observacaoInterpretacao).toContain(
      'divisão por zero',
    );
    expect(service.obterExplicacaoKpi('KPI-008').formula).toContain('custo_unitario_atual');
  });
});
