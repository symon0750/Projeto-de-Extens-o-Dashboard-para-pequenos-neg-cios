import type {
  BaseAnaliseEstatistica,
  OpcoesFiltroAnalise,
} from '@/modules/analytics/model/analytics.types';

export interface ConsultarBaseAnaliseParams {
  dataInicio: string;
  dataFim: string;
  categoriaId: string | null;
  semCategoria: boolean;
  produtoIds: string[] | null;
}

export interface IAnalyticsRepository {
  obterOpcoesFiltro(): Promise<OpcoesFiltroAnalise>;
  obterBaseAnalise(params: ConsultarBaseAnaliseParams): Promise<BaseAnaliseEstatistica>;
}
