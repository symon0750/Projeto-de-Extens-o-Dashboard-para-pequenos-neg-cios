import type {
  DashboardEstoqueAtual,
  DashboardVendasResumo,
  GranularidadeTemporal,
} from '@/modules/dashboard/model/dashboard.types';

export interface ConsultarDashboardVendasParams {
  dataInicio: string;
  dataFim: string;
  granularidade: GranularidadeTemporal;
}

export interface IDashboardRepository {
  obterResumoVendas(params: ConsultarDashboardVendasParams): Promise<DashboardVendasResumo>;
  obterSituacaoEstoqueAtual(): Promise<DashboardEstoqueAtual>;
}
