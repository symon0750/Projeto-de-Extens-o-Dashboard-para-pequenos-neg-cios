import { z } from 'zod';
import type { SituacaoEstoque } from '@/modules/inventory/model/inventory.types';
import type { UnidadeMedida } from '@/modules/products/model/product.types';
import { formatarDataBR, obterDataAtualFortalezaISO, somarDiasISO } from '@/shared/utils/date';

export const PRESETS_PERIODO_DASHBOARD = [
  'ULTIMOS_7_DIAS',
  'ULTIMOS_30_DIAS',
  'MES_ATUAL',
  'MES_ANTERIOR',
  'PERSONALIZADO',
] as const;

export type PresetPeriodoDashboard = (typeof PRESETS_PERIODO_DASHBOARD)[number];

export const PRESET_PERIODO_META: Record<
  PresetPeriodoDashboard,
  { rotulo: string; descricao: string }
> = {
  ULTIMOS_7_DIAS: {
    rotulo: 'Últimos 7 dias',
    descricao: 'Últimos 7 dias corridos incluindo hoje (America/Fortaleza).',
  },
  ULTIMOS_30_DIAS: {
    rotulo: 'Últimos 30 dias',
    descricao: 'Período padrão: últimos 30 dias corridos incluindo hoje (America/Fortaleza).',
  },
  MES_ATUAL: {
    rotulo: 'Mês atual',
    descricao: 'Do primeiro dia do mês corrente até a data atual.',
  },
  MES_ANTERIOR: {
    rotulo: 'Mês anterior',
    descricao: 'Mês calendário anterior completo.',
  },
  PERSONALIZADO: {
    rotulo: 'Personalizado',
    descricao: 'Intervalo definido manualmente pelo comerciante.',
  },
};

export const GRANULARIDADES_TEMPORAIS = ['DAY', 'WEEK', 'MONTH'] as const;
export type GranularidadeTemporal = (typeof GRANULARIDADES_TEMPORAIS)[number];

export const PREFERENCIAS_GRANULARIDADE = ['AUTO', 'DAY', 'WEEK', 'MONTH'] as const;
export type PreferenciaGranularidade = (typeof PREFERENCIAS_GRANULARIDADE)[number];

export const GRANULARIDADE_META: Record<GranularidadeTemporal, { rotulo: string }> = {
  DAY: { rotulo: 'Diário' },
  WEEK: { rotulo: 'Semanal' },
  MONTH: { rotulo: 'Mensal' },
};

export type StatusCoberturaBucket =
  'COBERTO' | 'PARCIAL_COM_DADOS' | 'COBERTO_ZERO' | 'NAO_OPERACIONAL' | 'FUTURO' | 'SEM_COBERTURA';

export type CriterioRankingProdutos = 'QUANTIDADE' | 'FATURAMENTO' | 'FREQUENCIA';

export const CODIGOS_KPI = [
  'KPI-001',
  'KPI-002',
  'KPI-003',
  'KPI-004',
  'KPI-005',
  'KPI-006',
  'KPI-007',
  'KPI-008',
] as const;
export type CodigoKPI = (typeof CODIGOS_KPI)[number];

export interface KpiDefinicao {
  codigo: CodigoKPI;
  titulo: string;
  definicao: string;
  formula: string;
  observacaoInterpretacao: string;
  rotaDetalhe: string;
  rotuloRota: string;
}

export const KPI_DEFINICOES: Record<CodigoKPI, KpiDefinicao> = {
  'KPI-001': {
    codigo: 'KPI-001',
    titulo: 'Faturamento no período',
    definicao:
      'Soma do valor final das vendas válidas (concluídas e não canceladas) dentro do período selecionado, considerando vendas manuais e históricas importadas.',
    formula: 'Σ [ (quantidade × preço_unitário_praticado) − desconto_total ] das vendas COMPLETED',
    observacaoInterpretacao:
      'Vendas canceladas são excluídas. Tributos, taxas de pagamento, despesas operacionais e lucro líquido não integram este cálculo no MVP.',
    rotaDetalhe: '/vendas',
    rotuloRota: 'Consultar vendas',
  },
  'KPI-002': {
    codigo: 'KPI-002',
    titulo: 'Quantidade de vendas',
    definicao:
      'Total de transações comerciais concluídas e não canceladas no período filtrado, independentemente de quantos itens cada venda contenha.',
    formula: 'Contagem de vendas distintas com situação = COMPLETED no intervalo',
    observacaoInterpretacao:
      'Uma venda com vários produtos conta como 1 transação. Vendas canceladas permanecem em auditoria e não entram na contagem.',
    rotaDetalhe: '/vendas',
    rotuloRota: 'Ver histórico',
  },
  'KPI-003': {
    codigo: 'KPI-003',
    titulo: 'Quantidade comercializada',
    definicao:
      'Total físico vendido nos itens das vendas válidas do período, sempre segmentado por unidade de medida compatível (un, kg, g, L, mL, m).',
    formula: 'Σ quantidade por unidade_medida dos itens de vendas COMPLETED',
    observacaoInterpretacao:
      'Unidades incompatíveis nunca são somadas entre si (por exemplo, quilogramas não são somados com unidades).',
    rotaDetalhe: '/vendas',
    rotuloRota: 'Detalhar itens',
  },
  'KPI-004': {
    codigo: 'KPI-004',
    titulo: 'Ticket médio',
    definicao:
      'Valor médio por transação válida concluída no período selecionado, útil para acompanhar o gasto típico por atendimento.',
    formula: 'Faturamento no período ÷ Quantidade de vendas válidas',
    observacaoInterpretacao:
      'Quando não há vendas válidas no período, o indicador é exibido como indisponível (—) para evitar divisão por zero enganosa.',
    rotaDetalhe: '/vendas',
    rotuloRota: 'Analisar vendas',
  },
  'KPI-005': {
    codigo: 'KPI-005',
    titulo: 'Produtos mais vendidos',
    definicao:
      'Ranking de produtos no período. A comparação por quantidade é feita exclusivamente dentro da mesma unidade de medida; para comparar produtos de unidades diferentes, utiliza-se faturamento ou frequência de transações.',
    formula:
      'Agrupamento por produto: Σ quantidade (dentro da mesma unidade), Σ subtotal (faturamento) ou contagem de vendas distintas',
    observacaoInterpretacao:
      'Evite comparar diretamente quilos com unidades em volume físico; utilize a visão de faturamento ou presença em transações quando misturar unidades.',
    rotaDetalhe: '/produtos',
    rotuloRota: 'Abrir catálogo',
  },
  'KPI-006': {
    codigo: 'KPI-006',
    titulo: 'Produtos com estoque baixo',
    definicao:
      'Quantidade de produtos ativos cujo saldo atual disponível é positivo, porém igual ou inferior ao estoque mínimo configurado.',
    formula: 'Contagem de produtos com ativo = true e 0 < estoque_atual ≤ estoque_minimo',
    observacaoInterpretacao:
      'Reflete a posição atual do estoque e não muda ao alterar o filtro de datas das vendas. Produtos inativos não entram nos alertas.',
    rotaDetalhe: '/estoque',
    rotuloRota: 'Gerenciar estoque',
  },
  'KPI-007': {
    codigo: 'KPI-007',
    titulo: 'Produtos sem estoque',
    definicao:
      'Quantidade de produtos ativos que estão atualmente com saldo disponível zerado e exigem reposição imediata para novas vendas manuais.',
    formula: 'Contagem de produtos com ativo = true e estoque_atual = 0',
    observacaoInterpretacao:
      'Reflete o saldo presente neste momento, independente do período selecionado para vendas. Produtos inativos não participam do alerta.',
    rotaDetalhe: '/estoque',
    rotuloRota: 'Repor estoque',
  },
  'KPI-008': {
    codigo: 'KPI-008',
    titulo: 'Valor estimado do estoque',
    definicao:
      'Estimativa financeira do estoque atual dos produtos ativos com custo unitário cadastrado, multiplicando a quantidade atual pelo último custo unitário informado.',
    formula: 'Σ (estoque_atual × custo_unitario_atual) para produtos ativos com custo conhecido',
    observacaoInterpretacao:
      'Produtos sem custo unitário informado ficam fora da soma e são sinalizados separadamente para que você não interprete o valor parcial como cobertura total.',
    rotaDetalhe: '/produtos',
    rotuloRota: 'Revisar custos',
  },
};

export interface PeriodoDashboardFiltro {
  dataInicio: string;
  dataFim: string;
  granularidadePreferida: PreferenciaGranularidade;
}

export interface QuantidadePorUnidade {
  unidadeMedida: UnidadeMedida;
  quantidadeTotal: number;
  faturamentoTotal: number;
  frequenciaVendas: number;
  produtosDistintos: number;
}

export interface ProdutoRankingDashboard {
  produtoId: string;
  codigoReferencia: string;
  nome: string;
  categoriaId: string | null;
  categoriaNome: string;
  unidadeMedida: UnidadeMedida;
  ativo: boolean;
  quantidadeVendida: number;
  faturamento: number;
  frequenciaVendas: number;
}

export interface CategoriaQuantidadeUnidade {
  unidadeMedida: UnidadeMedida;
  quantidadeVendida: number;
}

export interface DesempenhoCategoriaDashboard {
  categoriaId: string | null;
  categoriaNome: string;
  faturamento: number;
  frequenciaVendas: number;
  produtosDistintos: number;
  quantidadesPorUnidade: CategoriaQuantidadeUnidade[];
}

export interface PontoSerieTemporalDashboard {
  bucketChave: string;
  periodoInicio: string;
  periodoFim: string;
  faturamento: number | null;
  quantidadeVendas: number | null;
  coberturaStatus: StatusCoberturaBucket;
  diasFuncionamento: number;
  diasFuncionamentoCobertos: number;
  diasSemProgramacao: number;
}

export interface CoberturaTemporalDashboard {
  diasNoPeriodo: number;
  diasAteHoje: number;
  diasSemProgramacao: number;
  diasFuncionamento: number;
  diasFuncionamentoCobertos: number;
  diasCobertos: number;
  diasSemCobertura: number;
  coberturaManualDesde: string | null;
  lotesCompletosNoPeriodo: number;
  temCoberturaCompleta: boolean;
  temCoberturaParcial: boolean;
}

export interface DashboardVendasResumo {
  periodo: {
    dataInicio: string;
    dataFim: string;
    granularidade: GranularidadeTemporal;
    fusoHorario: 'America/Fortaleza';
    moeda: 'BRL';
  };
  resumo: {
    faturamentoTotal: number;
    quantidadeVendas: number;
    ticketMedio: number | null;
    vendasManuaisValidas: number;
    vendasImportadasValidas: number;
    vendasCanceladasPeriodo: number;
  };
  quantidadesPorUnidade: QuantidadePorUnidade[];
  rankingProdutos: ProdutoRankingDashboard[];
  desempenhoCategorias: DesempenhoCategoriaDashboard[];
  serieTemporal: PontoSerieTemporalDashboard[];
  cobertura: CoberturaTemporalDashboard;
}

export interface AlertaEstoqueProdutoDashboard {
  produtoId: string;
  codigoReferencia: string;
  nome: string;
  categoriaNome: string;
  unidadeMedida: UnidadeMedida;
  estoqueAtual: number;
  estoqueMinimo: number;
  situacaoEstoque: Exclude<SituacaoEstoque, 'INATIVO' | 'NORMAL'>;
  custoUnitarioAtual: number | null;
}

export interface DashboardEstoqueAtual {
  resumo: {
    totalProdutosAtivos: number;
    totalProdutosInativos: number;
    produtosEstoqueBaixo: number;
    produtosSemEstoque: number;
    produtosEstoqueNormal: number;
    produtosComCusto: number;
    produtosSemCusto: number;
    produtosComSaldoSemCusto: number;
    valorEstimadoEstoque: number | null;
  };
  alertasReposicao: AlertaEstoqueProdutoDashboard[];
}

const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;

export const periodoDashboardSchema = z
  .object({
    dataInicio: z.string().regex(isoDateRegex, 'Informe a data inicial no formato AAAA-MM-DD.'),
    dataFim: z.string().regex(isoDateRegex, 'Informe a data final no formato AAAA-MM-DD.'),
  })
  .refine((data) => data.dataInicio <= data.dataFim, {
    message: 'A data inicial não pode ser posterior à data final.',
    path: ['dataInicio'],
  });

export function calcularDiasInclusivos(dataInicioISO: string, dataFimISO: string): number {
  const [y1, m1, d1] = dataInicioISO.split('-').map(Number);
  const [y2, m2, d2] = dataFimISO.split('-').map(Number);
  const t1 = Date.UTC(y1, m1 - 1, d1);
  const t2 = Date.UTC(y2, m2 - 1, d2);
  return Math.max(1, Math.round((t2 - t1) / 86_400_000) + 1);
}

export function obterIntervaloPresetDashboard(
  preset: Exclude<PresetPeriodoDashboard, 'PERSONALIZADO'>,
  agora: Date = new Date(),
): { dataInicio: string; dataFim: string } {
  const hoje = obterDataAtualFortalezaISO(agora);

  switch (preset) {
    case 'ULTIMOS_7_DIAS':
      return {
        dataInicio: somarDiasISO(hoje, -6),
        dataFim: hoje,
      };
    case 'ULTIMOS_30_DIAS':
      return {
        dataInicio: somarDiasISO(hoje, -29),
        dataFim: hoje,
      };
    case 'MES_ATUAL':
      return {
        dataInicio: `${hoje.slice(0, 8)}01`,
        dataFim: hoje,
      };
    case 'MES_ANTERIOR': {
      const [ano, mes] = hoje.split('-').map(Number);
      const primeiroDiaMesAtual = new Date(Date.UTC(ano, mes - 1, 1));
      const ultimoDiaMesAnterior = new Date(primeiroDiaMesAtual.getTime() - 86_400_000);
      const primeiroDiaMesAnterior = new Date(
        Date.UTC(ultimoDiaMesAnterior.getUTCFullYear(), ultimoDiaMesAnterior.getUTCMonth(), 1),
      );
      return {
        dataInicio: primeiroDiaMesAnterior.toISOString().slice(0, 10),
        dataFim: ultimoDiaMesAnterior.toISOString().slice(0, 10),
      };
    }
  }
}

export function resolverGranularidadeTemporal(
  dataInicioISO: string,
  dataFimISO: string,
  preferencia: PreferenciaGranularidade,
): GranularidadeTemporal {
  if (preferencia !== 'AUTO') {
    return preferencia;
  }
  const dias = calcularDiasInclusivos(dataInicioISO, dataFimISO);
  if (dias <= 45) {
    return 'DAY';
  }
  if (dias <= 180) {
    return 'WEEK';
  }
  return 'MONTH';
}

export function ordenarRankingProdutos(
  produtos: ReadonlyArray<ProdutoRankingDashboard>,
  criterio: CriterioRankingProdutos,
  unidadeSelecionada?: UnidadeMedida | null,
): ProdutoRankingDashboard[] {
  if (criterio === 'QUANTIDADE') {
    if (!unidadeSelecionada) {
      return [];
    }
    return produtos
      .filter((p) => p.unidadeMedida === unidadeSelecionada)
      .slice()
      .sort(
        (a, b) =>
          b.quantidadeVendida - a.quantidadeVendida ||
          b.faturamento - a.faturamento ||
          a.nome.localeCompare(b.nome, 'pt-BR'),
      );
  }

  if (criterio === 'FREQUENCIA') {
    return produtos
      .slice()
      .sort(
        (a, b) =>
          b.frequenciaVendas - a.frequenciaVendas ||
          b.faturamento - a.faturamento ||
          a.nome.localeCompare(b.nome, 'pt-BR'),
      );
  }

  return produtos
    .slice()
    .sort(
      (a, b) =>
        b.faturamento - a.faturamento ||
        b.frequenciaVendas - a.frequenciaVendas ||
        a.nome.localeCompare(b.nome, 'pt-BR'),
    );
}

const MESES_CURTOS_PT = [
  'jan',
  'fev',
  'mar',
  'abr',
  'mai',
  'jun',
  'jul',
  'ago',
  'set',
  'out',
  'nov',
  'dez',
] as const;

export function formatarRotuloBucketTemporal(
  ponto: Pick<PontoSerieTemporalDashboard, 'periodoInicio' | 'periodoFim'>,
  granularidade: GranularidadeTemporal,
): string {
  if (granularidade === 'DAY') {
    const [, m, d] = ponto.periodoInicio.split('-');
    return `${d}/${m}`;
  }

  if (granularidade === 'WEEK') {
    const [, m1, d1] = ponto.periodoInicio.split('-');
    const [, m2, d2] = ponto.periodoFim.split('-');
    if (ponto.periodoInicio === ponto.periodoFim) {
      return `${d1}/${m1}`;
    }
    return `${d1}/${m1}–${d2}/${m2}`;
  }

  const [ano, mes] = ponto.periodoInicio.split('-').map(Number);
  const nomeMes = MESES_CURTOS_PT[(mes - 1) % 12] ?? String(mes).padStart(2, '0');
  return `${nomeMes}/${ano}`;
}

export function descreverPeriodoBucketTemporal(
  ponto: Pick<PontoSerieTemporalDashboard, 'periodoInicio' | 'periodoFim'>,
): string {
  if (ponto.periodoInicio === ponto.periodoFim) {
    return formatarDataBR(ponto.periodoInicio);
  }
  return `${formatarDataBR(ponto.periodoInicio)} a ${formatarDataBR(ponto.periodoFim)}`;
}
