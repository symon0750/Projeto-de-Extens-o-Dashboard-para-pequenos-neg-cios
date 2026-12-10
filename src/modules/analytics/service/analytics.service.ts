import {
  EXPLICACOES_ESTATISTICAS,
  filtroAnaliseSchema,
  type CodigoExplicacaoEstatistica,
  type ExplicacaoEstatistica,
  type FiltroAnaliseEstatistica,
  type OpcoesFiltroAnalise,
  type ResultadoAnaliseEstatistica,
} from '@/modules/analytics/model/analytics.types';
import type { IAnalyticsRepository } from '@/modules/analytics/service/analytics.repository';
import { AnalyticsSeriesService } from '@/modules/analytics/service/analytics-series.service';
import { AnalyticsStatisticsService } from '@/modules/analytics/service/analytics-statistics.service';
import { AppError } from '@/shared/types/errors';

export class AnalyticsService {
  private readonly statisticsService: AnalyticsStatisticsService;
  private readonly seriesService: AnalyticsSeriesService;

  constructor(
    private readonly repository: IAnalyticsRepository,
    statisticsService?: AnalyticsStatisticsService,
    seriesService?: AnalyticsSeriesService,
  ) {
    this.statisticsService = statisticsService ?? new AnalyticsStatisticsService();
    this.seriesService = seriesService ?? new AnalyticsSeriesService(this.statisticsService);
  }

  async obterOpcoesFiltro(): Promise<OpcoesFiltroAnalise> {
    return this.repository.obterOpcoesFiltro();
  }

  async analisarDadosComerciais(
    filtro: FiltroAnaliseEstatistica,
  ): Promise<ResultadoAnaliseEstatistica> {
    const parsed = filtroAnaliseSchema.safeParse(filtro);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      throw new AppError(
        'VALIDATION_ERROR',
        firstIssue?.message ?? 'Parâmetros inválidos para a análise estatística.',
      );
    }

    const semCategoria = parsed.data.categoriaFiltro === 'SEM_CATEGORIA';
    const categoriaId =
      parsed.data.categoriaFiltro === 'TODAS' || semCategoria ? null : parsed.data.categoriaFiltro;

    const produtoIds = parsed.data.modoSelecao === 'TODOS' ? null : parsed.data.produtoIds;

    const base = await this.repository.obterBaseAnalise({
      dataInicio: parsed.data.dataInicio,
      dataFim: parsed.data.dataFim,
      categoriaId,
      semCategoria,
      produtoIds,
    });

    return this.seriesService.prepararAnalise(base, parsed.data);
  }

  obterExplicacaoMedida(codigo: CodigoExplicacaoEstatistica): ExplicacaoEstatistica {
    return EXPLICACOES_ESTATISTICAS[codigo];
  }

  listarExplicacoesMedidas(): ExplicacaoEstatistica[] {
    return Object.values(EXPLICACOES_ESTATISTICAS);
  }
}
