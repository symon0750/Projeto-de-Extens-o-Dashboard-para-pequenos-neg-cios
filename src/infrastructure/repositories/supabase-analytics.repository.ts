import type { PostgrestError, SupabaseClient } from '@supabase/supabase-js';
import type {
  BaseAnaliseEstatistica,
  OpcoesFiltroAnalise,
} from '@/modules/analytics/model/analytics.types';
import type {
  ConsultarBaseAnaliseParams,
  IAnalyticsRepository,
} from '@/modules/analytics/service/analytics.repository';
import type { UnidadeMedida } from '@/modules/products/model/product.types';
import { AppError } from '@/shared/types/errors';

interface RawOpcoesFiltroResponse {
  categorias: Array<{
    id: string;
    nome: string;
    ativo: boolean;
  }>;
  produtos: Array<{
    id: string;
    codigo_referencia: string;
    nome: string;
    categoria_id: string | null;
    categoria_nome: string;
    unidade_medida: UnidadeMedida;
    ativo: boolean;
    tem_historico_vendas: boolean;
  }>;
}

interface RawBaseAnaliseResponse {
  periodo: {
    data_inicio: string;
    data_fim: string;
    hoje_fortaleza: string;
    fuso_horario: 'America/Fortaleza';
    moeda: 'BRL';
    cobertura_manual_desde: string | null;
  };
  resumo_vendas: {
    vendas_validas_periodo: number | string;
    vendas_validas_recorte: number | string;
    vendas_manuais_recorte: number | string;
    vendas_importadas_recorte: number | string;
    vendas_canceladas_periodo: number | string;
  };
  produtos: Array<{
    id: string;
    codigo_referencia: string;
    nome: string;
    categoria_id: string | null;
    categoria_nome: string;
    unidade_medida: UnidadeMedida;
    ativo: boolean;
  }>;
  dias_calendario: Array<{
    data_dia: string;
    dia_semana: number | string;
    no_futuro: boolean;
    funciona: boolean | null;
    coberto_manual: boolean;
    coberto_import: boolean;
    dia_coberto: boolean;
  }>;
  agregados_diarios: Array<{
    data_dia: string;
    produto_id: string;
    quantidade: number | string;
    faturamento: number | string;
    vendas_distintas: number | string;
    itens_count: number | string;
  }>;
  lotes_historicos: Array<{
    id: string;
    nome_arquivo: string;
    periodo_coberto_inicio: string;
    periodo_coberto_fim: string;
    historico_completo: boolean;
  }>;
}

function mapPostgrestError(error: PostgrestError, fallbackMessage: string): AppError {
  if (error.code === '42501') {
    return new AppError(
      'UNAUTHENTICATED',
      'Sua sessão não possui permissão para consultar esta análise.',
      error,
    );
  }
  if (error.code === '22023') {
    return new AppError('VALIDATION_ERROR', error.message || fallbackMessage, error);
  }
  if (error.code === 'P0002') {
    return new AppError('NOT_FOUND', error.message || 'Estabelecimento não encontrado.', error);
  }
  return new AppError('UNKNOWN_ERROR', error.message || fallbackMessage, error);
}

function mapOpcoesFiltro(raw: RawOpcoesFiltroResponse): OpcoesFiltroAnalise {
  return {
    categorias: (raw.categorias ?? []).map((c) => ({
      id: c.id,
      nome: c.nome,
      ativo: Boolean(c.ativo),
    })),
    produtos: (raw.produtos ?? []).map((p) => ({
      id: p.id,
      codigoReferencia: p.codigo_referencia,
      nome: p.nome,
      categoriaId: p.categoria_id,
      categoriaNome: p.categoria_nome,
      unidadeMedida: p.unidade_medida,
      ativo: Boolean(p.ativo),
      temHistoricoVendas: Boolean(p.tem_historico_vendas),
    })),
  };
}

function mapBaseAnalise(raw: RawBaseAnaliseResponse): BaseAnaliseEstatistica {
  return {
    periodo: {
      dataInicio: raw.periodo.data_inicio,
      dataFim: raw.periodo.data_fim,
      hojeFortaleza: raw.periodo.hoje_fortaleza,
      fusoHorario: raw.periodo.fuso_horario,
      moeda: raw.periodo.moeda,
      coberturaManualDesde: raw.periodo.cobertura_manual_desde ?? null,
    },
    resumoVendas: {
      vendasValidasPeriodo: Number(raw.resumo_vendas.vendas_validas_periodo ?? 0),
      vendasValidasRecorte: Number(raw.resumo_vendas.vendas_validas_recorte ?? 0),
      vendasManuaisRecorte: Number(raw.resumo_vendas.vendas_manuais_recorte ?? 0),
      vendasImportadasRecorte: Number(raw.resumo_vendas.vendas_importadas_recorte ?? 0),
      vendasCanceladasPeriodo: Number(raw.resumo_vendas.vendas_canceladas_periodo ?? 0),
    },
    produtos: (raw.produtos ?? []).map((p) => ({
      id: p.id,
      codigoReferencia: p.codigo_referencia,
      nome: p.nome,
      categoriaId: p.categoria_id,
      categoriaNome: p.categoria_nome,
      unidadeMedida: p.unidade_medida,
      ativo: Boolean(p.ativo),
    })),
    diasCalendario: (raw.dias_calendario ?? []).map((d) => ({
      dataDia: d.data_dia,
      diaSemana: Number(d.dia_semana),
      noFuturo: Boolean(d.no_futuro),
      funciona: d.funciona === null || d.funciona === undefined ? null : Boolean(d.funciona),
      cobertoManual: Boolean(d.coberto_manual),
      cobertoImport: Boolean(d.coberto_import),
      diaCoberto: Boolean(d.dia_coberto),
    })),
    agregadosDiarios: (raw.agregados_diarios ?? []).map((a) => ({
      dataDia: a.data_dia,
      produtoId: a.produto_id,
      quantidade: Number(a.quantidade ?? 0),
      faturamento: Number(a.faturamento ?? 0),
      vendasDistintas: Number(a.vendas_distintas ?? 0),
      itensCount: Number(a.itens_count ?? 0),
    })),
    lotesHistoricos: (raw.lotes_historicos ?? []).map((l) => ({
      id: l.id,
      nomeArquivo: l.nome_arquivo,
      periodoCobertoInicio: l.periodo_coberto_inicio,
      periodoCobertoFim: l.periodo_coberto_fim,
      historicoCompleto: Boolean(l.historico_completo),
    })),
  };
}

export class SupabaseAnalyticsRepository implements IAnalyticsRepository {
  constructor(private readonly client: SupabaseClient) {}

  private async ensureAuthenticated(): Promise<void> {
    const { data, error } = await this.client.auth.getUser();
    if (error || !data.user) {
      throw new AppError('UNAUTHENTICATED', 'Sessão autenticada obrigatória.');
    }
  }

  async obterOpcoesFiltro(): Promise<OpcoesFiltroAnalise> {
    await this.ensureAuthenticated();

    const { data, error } = await this.client.rpc('obter_opcoes_filtro_analise');
    if (error) {
      throw mapPostgrestError(error, 'Não foi possível carregar os produtos e categorias.');
    }
    if (!data || typeof data !== 'object') {
      throw new AppError('UNKNOWN_ERROR', 'Resposta inválida ao carregar opções de análise.');
    }
    return mapOpcoesFiltro(data as RawOpcoesFiltroResponse);
  }

  async obterBaseAnalise(params: ConsultarBaseAnaliseParams): Promise<BaseAnaliseEstatistica> {
    await this.ensureAuthenticated();

    const { data, error } = await this.client.rpc('obter_base_analise_estatistica', {
      p_data_inicio: params.dataInicio,
      p_data_fim: params.dataFim,
      p_categoria_id: params.categoriaId,
      p_sem_categoria: params.semCategoria,
      p_produto_ids: params.produtoIds,
    });

    if (error) {
      throw mapPostgrestError(
        error,
        'Não foi possível carregar os dados para análise estatística.',
      );
    }
    if (!data || typeof data !== 'object') {
      throw new AppError('UNKNOWN_ERROR', 'Resposta inválida ao consultar dados da análise.');
    }
    return mapBaseAnalise(data as RawBaseAnaliseResponse);
  }
}
