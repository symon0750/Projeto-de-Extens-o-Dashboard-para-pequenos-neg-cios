import type { PostgrestError, SupabaseClient } from '@supabase/supabase-js';
import type {
  DashboardEstoqueAtual,
  DashboardVendasResumo,
  GranularidadeTemporal,
  StatusCoberturaBucket,
} from '@/modules/dashboard/model/dashboard.types';
import type {
  ConsultarDashboardVendasParams,
  IDashboardRepository,
} from '@/modules/dashboard/service/dashboard.repository';
import type { UnidadeMedida } from '@/modules/products/model/product.types';
import { AppError } from '@/shared/types/errors';

interface RawVendasResumoResponse {
  periodo: {
    data_inicio: string;
    data_fim: string;
    granularidade: GranularidadeTemporal;
    fuso_horario: 'America/Fortaleza';
    moeda: 'BRL';
  };
  resumo: {
    faturamento_total: number | string;
    quantidade_vendas: number | string;
    ticket_medio: number | string | null;
    vendas_manuais_validas: number | string;
    vendas_importadas_validas: number | string;
    vendas_canceladas_periodo: number | string;
  };
  quantidades_por_unidade: Array<{
    unidade_medida: UnidadeMedida;
    quantidade_total: number | string;
    faturamento_total: number | string;
    frequencia_vendas: number | string;
    produtos_distintos: number | string;
  }>;
  ranking_produtos: Array<{
    produto_id: string;
    codigo_referencia: string;
    nome: string;
    categoria_id: string | null;
    categoria_nome: string;
    unidade_medida: UnidadeMedida;
    ativo: boolean;
    quantidade_vendida: number | string;
    faturamento: number | string;
    frequencia_vendas: number | string;
  }>;
  desempenho_categorias: Array<{
    categoria_id: string | null;
    categoria_nome: string;
    faturamento: number | string;
    frequencia_vendas: number | string;
    produtos_distintos: number | string;
    quantidades_por_unidade: Array<{
      unidade_medida: UnidadeMedida;
      quantidade_vendida: number | string;
    }>;
  }>;
  serie_temporal: Array<{
    bucket_chave: string;
    periodo_inicio: string;
    periodo_fim: string;
    faturamento: number | string | null;
    quantidade_vendas: number | string | null;
    cobertura_status: StatusCoberturaBucket;
    dias_funcionamento: number | string;
    dias_funcionamento_cobertos: number | string;
    dias_sem_programacao: number | string;
  }>;
  cobertura: {
    dias_no_periodo: number | string;
    dias_ate_hoje: number | string;
    dias_sem_programacao: number | string;
    dias_funcionamento: number | string;
    dias_funcionamento_cobertos: number | string;
    dias_cobertos: number | string;
    dias_sem_cobertura: number | string;
    cobertura_manual_desde: string | null;
    lotes_completos_no_periodo: number | string;
    tem_cobertura_completa: boolean;
    tem_cobertura_parcial: boolean;
  };
}

interface RawEstoqueAtualResponse {
  resumo: {
    total_produtos_ativos: number | string;
    total_produtos_inativos: number | string;
    produtos_estoque_baixo: number | string;
    produtos_sem_estoque: number | string;
    produtos_estoque_normal: number | string;
    produtos_com_custo: number | string;
    produtos_sem_custo: number | string;
    produtos_com_saldo_sem_custo: number | string;
    valor_estimado_estoque: number | string | null;
  };
  alertas_reposicao: Array<{
    produto_id: string;
    codigo_referencia: string;
    nome: string;
    categoria_nome: string;
    unidade_medida: UnidadeMedida;
    estoque_atual: number | string;
    estoque_minimo: number | string;
    situacao_estoque: 'ESTOQUE_BAIXO' | 'SEM_ESTOQUE';
    custo_unitario_atual: number | string | null;
  }>;
}

function mapPostgrestError(error: PostgrestError, fallbackMessage: string): AppError {
  if (error.code === '42501') {
    return new AppError(
      'UNAUTHENTICATED',
      'Sua sessão não possui permissão para consultar estes indicadores.',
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

function mapVendasResumo(raw: RawVendasResumoResponse): DashboardVendasResumo {
  return {
    periodo: {
      dataInicio: raw.periodo.data_inicio,
      dataFim: raw.periodo.data_fim,
      granularidade: raw.periodo.granularidade,
      fusoHorario: raw.periodo.fuso_horario,
      moeda: raw.periodo.moeda,
    },
    resumo: {
      faturamentoTotal: Number(raw.resumo.faturamento_total ?? 0),
      quantidadeVendas: Number(raw.resumo.quantidade_vendas ?? 0),
      ticketMedio:
        raw.resumo.ticket_medio === null || raw.resumo.ticket_medio === undefined
          ? null
          : Number(raw.resumo.ticket_medio),
      vendasManuaisValidas: Number(raw.resumo.vendas_manuais_validas ?? 0),
      vendasImportadasValidas: Number(raw.resumo.vendas_importadas_validas ?? 0),
      vendasCanceladasPeriodo: Number(raw.resumo.vendas_canceladas_periodo ?? 0),
    },
    quantidadesPorUnidade: (raw.quantidades_por_unidade ?? []).map((q) => ({
      unidadeMedida: q.unidade_medida,
      quantidadeTotal: Number(q.quantidade_total),
      faturamentoTotal: Number(q.faturamento_total),
      frequenciaVendas: Number(q.frequencia_vendas),
      produtosDistintos: Number(q.produtos_distintos),
    })),
    rankingProdutos: (raw.ranking_produtos ?? []).map((p) => ({
      produtoId: p.produto_id,
      codigoReferencia: p.codigo_referencia,
      nome: p.nome,
      categoriaId: p.categoria_id,
      categoriaNome: p.categoria_nome,
      unidadeMedida: p.unidade_medida,
      ativo: p.ativo,
      quantidadeVendida: Number(p.quantidade_vendida),
      faturamento: Number(p.faturamento),
      frequenciaVendas: Number(p.frequencia_vendas),
    })),
    desempenhoCategorias: (raw.desempenho_categorias ?? []).map((c) => ({
      categoriaId: c.categoria_id,
      categoriaNome: c.categoria_nome,
      faturamento: Number(c.faturamento),
      frequenciaVendas: Number(c.frequencia_vendas),
      produtosDistintos: Number(c.produtos_distintos),
      quantidadesPorUnidade: (c.quantidades_por_unidade ?? []).map((qu) => ({
        unidadeMedida: qu.unidade_medida,
        quantidadeVendida: Number(qu.quantidade_vendida),
      })),
    })),
    serieTemporal: (raw.serie_temporal ?? []).map((s) => ({
      bucketChave: s.bucket_chave,
      periodoInicio: s.periodo_inicio,
      periodoFim: s.periodo_fim,
      faturamento:
        s.faturamento === null || s.faturamento === undefined ? null : Number(s.faturamento),
      quantidadeVendas:
        s.quantidade_vendas === null || s.quantidade_vendas === undefined
          ? null
          : Number(s.quantidade_vendas),
      coberturaStatus: s.cobertura_status,
      diasFuncionamento: Number(s.dias_funcionamento ?? 0),
      diasFuncionamentoCobertos: Number(s.dias_funcionamento_cobertos ?? 0),
      diasSemProgramacao: Number(s.dias_sem_programacao ?? 0),
    })),
    cobertura: {
      diasNoPeriodo: Number(raw.cobertura.dias_no_periodo ?? 0),
      diasAteHoje: Number(raw.cobertura.dias_ate_hoje ?? 0),
      diasSemProgramacao: Number(raw.cobertura.dias_sem_programacao ?? 0),
      diasFuncionamento: Number(raw.cobertura.dias_funcionamento ?? 0),
      diasFuncionamentoCobertos: Number(raw.cobertura.dias_funcionamento_cobertos ?? 0),
      diasCobertos: Number(raw.cobertura.dias_cobertos ?? 0),
      diasSemCobertura: Number(raw.cobertura.dias_sem_cobertura ?? 0),
      coberturaManualDesde: raw.cobertura.cobertura_manual_desde ?? null,
      lotesCompletosNoPeriodo: Number(raw.cobertura.lotes_completos_no_periodo ?? 0),
      temCoberturaCompleta: Boolean(raw.cobertura.tem_cobertura_completa),
      temCoberturaParcial: Boolean(raw.cobertura.tem_cobertura_parcial),
    },
  };
}

function mapEstoqueAtual(raw: RawEstoqueAtualResponse): DashboardEstoqueAtual {
  return {
    resumo: {
      totalProdutosAtivos: Number(raw.resumo.total_produtos_ativos ?? 0),
      totalProdutosInativos: Number(raw.resumo.total_produtos_inativos ?? 0),
      produtosEstoqueBaixo: Number(raw.resumo.produtos_estoque_baixo ?? 0),
      produtosSemEstoque: Number(raw.resumo.produtos_sem_estoque ?? 0),
      produtosEstoqueNormal: Number(raw.resumo.produtos_estoque_normal ?? 0),
      produtosComCusto: Number(raw.resumo.produtos_com_custo ?? 0),
      produtosSemCusto: Number(raw.resumo.produtos_sem_custo ?? 0),
      produtosComSaldoSemCusto: Number(raw.resumo.produtos_com_saldo_sem_custo ?? 0),
      valorEstimadoEstoque:
        raw.resumo.valor_estimado_estoque === null ||
        raw.resumo.valor_estimado_estoque === undefined
          ? null
          : Number(raw.resumo.valor_estimado_estoque),
    },
    alertasReposicao: (raw.alertas_reposicao ?? []).map((a) => ({
      produtoId: a.produto_id,
      codigoReferencia: a.codigo_referencia,
      nome: a.nome,
      categoriaNome: a.categoria_nome,
      unidadeMedida: a.unidade_medida,
      estoqueAtual: Number(a.estoque_atual),
      estoqueMinimo: Number(a.estoque_minimo),
      situacaoEstoque: a.situacao_estoque,
      custoUnitarioAtual:
        a.custo_unitario_atual === null || a.custo_unitario_atual === undefined
          ? null
          : Number(a.custo_unitario_atual),
    })),
  };
}

export class SupabaseDashboardRepository implements IDashboardRepository {
  constructor(private readonly client: SupabaseClient) {}

  private async ensureAuthenticated(): Promise<void> {
    const { data, error } = await this.client.auth.getUser();
    if (error || !data.user) {
      throw new AppError('UNAUTHENTICATED', 'Sessão autenticada obrigatória.');
    }
  }

  async obterResumoVendas(params: ConsultarDashboardVendasParams): Promise<DashboardVendasResumo> {
    await this.ensureAuthenticated();

    const { data, error } = await this.client.rpc('obter_dashboard_vendas_resumo', {
      p_data_inicio: params.dataInicio,
      p_data_fim: params.dataFim,
      p_granularidade: params.granularidade,
    });

    if (error) {
      throw mapPostgrestError(error, 'Não foi possível carregar os indicadores de vendas.');
    }

    if (!data || typeof data !== 'object') {
      throw new AppError('UNKNOWN_ERROR', 'Resposta inválida ao consultar indicadores de vendas.');
    }

    return mapVendasResumo(data as RawVendasResumoResponse);
  }

  async obterSituacaoEstoqueAtual(): Promise<DashboardEstoqueAtual> {
    await this.ensureAuthenticated();

    const { data, error } = await this.client.rpc('obter_dashboard_estoque_atual');

    if (error) {
      throw mapPostgrestError(error, 'Não foi possível carregar os indicadores atuais de estoque.');
    }

    if (!data || typeof data !== 'object') {
      throw new AppError(
        'UNKNOWN_ERROR',
        'Resposta inválida ao consultar a situação atual do estoque.',
      );
    }

    return mapEstoqueAtual(data as RawEstoqueAtualResponse);
  }
}
