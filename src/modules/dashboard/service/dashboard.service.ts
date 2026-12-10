import {
  KPI_DEFINICOES,
  periodoDashboardSchema,
  resolverGranularidadeTemporal,
  type CodigoKPI,
  type DashboardEstoqueAtual,
  type DashboardVendasResumo,
  type KpiDefinicao,
  type PeriodoDashboardFiltro,
} from '@/modules/dashboard/model/dashboard.types';
import type { IDashboardRepository } from '@/modules/dashboard/service/dashboard.repository';
import { AppError } from '@/shared/types/errors';

export class DashboardService {
  constructor(private readonly repository: IDashboardRepository) {}

  async obterIndicadoresVendas(filtro: PeriodoDashboardFiltro): Promise<DashboardVendasResumo> {
    const parsed = periodoDashboardSchema.safeParse({
      dataInicio: filtro.dataInicio,
      dataFim: filtro.dataFim,
    });

    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      throw new AppError(
        'VALIDATION_ERROR',
        firstIssue?.message ?? 'Intervalo de datas inválido para o dashboard.',
      );
    }

    const granularidade = resolverGranularidadeTemporal(
      parsed.data.dataInicio,
      parsed.data.dataFim,
      filtro.granularidadePreferida,
    );

    return this.repository.obterResumoVendas({
      dataInicio: parsed.data.dataInicio,
      dataFim: parsed.data.dataFim,
      granularidade,
    });
  }

  async obterSituacaoEstoqueAtual(): Promise<DashboardEstoqueAtual> {
    return this.repository.obterSituacaoEstoqueAtual();
  }

  obterExplicacaoKpi(codigo: CodigoKPI): KpiDefinicao {
    return KPI_DEFINICOES[codigo];
  }

  listarExplicacoesKpis(): KpiDefinicao[] {
    return Object.values(KPI_DEFINICOES);
  }
}
