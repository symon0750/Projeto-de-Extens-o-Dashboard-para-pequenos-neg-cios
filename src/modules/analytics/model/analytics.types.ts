import { z } from 'zod';
import type { UnidadeMedida } from '@/modules/products/model/product.types';
import { formatarDataBR, obterDataAtualFortalezaISO, somarDiasISO } from '@/shared/utils/date';

export const MODOS_SELECAO_PRODUTOS = ['TODOS', 'UM', 'VARIOS'] as const;
export type ModoSelecaoProdutos = (typeof MODOS_SELECAO_PRODUTOS)[number];

export const VARIAVEIS_ANALISE = ['QUANTIDADE', 'FATURAMENTO', 'PRECO_EFETIVO'] as const;
export type VariavelAnalise = (typeof VARIAVEIS_ANALISE)[number];

export const AGRUPAMENTOS_TEMPORAIS = ['DAY', 'WEEK', 'MONTH'] as const;
export type AgrupamentoTemporal = (typeof AGRUPAMENTOS_TEMPORAIS)[number];

export const PRESETS_PERIODO_ANALISE = [
  'ULTIMOS_30_DIAS',
  'ULTIMOS_90_DIAS',
  'ULTIMOS_12_MESES',
  'PERSONALIZADO',
] as const;
export type PresetPeriodoAnalise = (typeof PRESETS_PERIODO_ANALISE)[number];

export const VARIAVEL_ANALISE_META: Record<VariavelAnalise, { rotulo: string; resumo: string }> = {
  QUANTIDADE: {
    rotulo: 'Quantidade vendida',
    resumo:
      'Soma das unidades comercializadas por período. Produtos com unidades diferentes são analisados em grupos separados.',
  },
  FATURAMENTO: {
    rotulo: 'Faturamento líquido',
    resumo:
      'Soma dos subtotais líquidos dos itens de vendas válidas em BRL. Comparável monetariamente, sem representar lucro.',
  },
  PRECO_EFETIVO: {
    rotulo: 'Preço efetivo praticado',
    resumo:
      'Preço médio líquido ponderado pela quantidade no período (Σ subtotais ÷ Σ quantidades). Períodos sem venda ficam ausentes (nunca zero).',
  },
};

export const AGRUPAMENTO_TEMPORAL_META: Record<
  AgrupamentoTemporal,
  { rotulo: string; detalhe: string }
> = {
  DAY: {
    rotulo: 'Diário',
    detalhe: 'Dia civil no fuso America/Fortaleza.',
  },
  WEEK: {
    rotulo: 'Semanal',
    detalhe: 'Semana de segunda-feira a domingo no fuso America/Fortaleza.',
  },
  MONTH: {
    rotulo: 'Mensal',
    detalhe: 'Mês-calendário no fuso America/Fortaleza.',
  },
};

export const PRESET_PERIODO_ANALISE_META: Record<
  PresetPeriodoAnalise,
  { rotulo: string; descricao: string }
> = {
  ULTIMOS_30_DIAS: {
    rotulo: 'Últimos 30 dias',
    descricao: 'Últimos 30 dias corridos até hoje (America/Fortaleza).',
  },
  ULTIMOS_90_DIAS: {
    rotulo: 'Últimos 90 dias',
    descricao: 'Últimos 90 dias corridos até hoje (America/Fortaleza).',
  },
  ULTIMOS_12_MESES: {
    rotulo: 'Últimos 12 meses',
    descricao: 'Últimos 365 dias corridos até hoje (America/Fortaleza).',
  },
  PERSONALIZADO: {
    rotulo: 'Personalizado',
    descricao: 'Intervalo livre de até 5 anos (1.827 dias).',
  },
};

export const CODIGOS_EXPLICACAO_ESTATISTICA = [
  'MEDIA',
  'MEDIANA',
  'MODA',
  'MIN_MAX_AMPLITUDE',
  'VARIANCIA_POPULACIONAL',
  'DESVIO_PADRAO_POPULACIONAL',
  'COEFICIENTE_VARIACAO',
  'QUARTIS_R7',
  'PRECO_EFETIVO',
  'HISTOGRAMA',
  'BOX_PLOT',
  'COBERTURA_ZEROS',
  'PADRAO_TEMPORAL',
] as const;

export type CodigoExplicacaoEstatistica = (typeof CODIGOS_EXPLICACAO_ESTATISTICA)[number];

export interface ExplicacaoEstatistica {
  codigo: CodigoExplicacaoEstatistica;
  titulo: string;
  oQueMede: string;
  formula: string;
  criterioAdequacao: string;
  limitesInterpretacao: string;
}

export const EXPLICACOES_ESTATISTICAS: Record<CodigoExplicacaoEstatistica, ExplicacaoEstatistica> =
  {
    MEDIA: {
      codigo: 'MEDIA',
      titulo: 'Média aritmética',
      oQueMede:
        'Valor médio por período observado na série selecionada (total acumulado dividido pelo número de observações válidas n).',
      formula: 'μ = (Σ xᵢ) / n',
      criterioAdequacao: 'Calculada sempre que n ≥ 1.',
      limitesInterpretacao:
        'É sensível a valores extremos (picos ou quedas atípicas). Compare com a mediana para verificar se poucos períodos concentram o volume.',
    },
    MEDIANA: {
      codigo: 'MEDIANA',
      titulo: 'Mediana (Q2)',
      oQueMede:
        'Valor central que divide o conjunto ordenado de n observações em duas metades com 50% dos pontos abaixo e 50% acima.',
      formula: 'Quartil R-7 para p = 0,50 (valor central ou média dos dois valores centrais)',
      criterioAdequacao: 'Calculada sempre que n ≥ 1.',
      limitesInterpretacao:
        'Resiste melhor a dias ou meses atípicos do que a média, mas isoladamente não revela a amplitude dos extremos.',
    },
    MODA: {
      codigo: 'MODA',
      titulo: 'Moda',
      oQueMede:
        'Valor(es) que aparece(m) com maior frequência absoluta no conjunto de observações válidas.',
      formula: 'argmaxₓ freq(x), exigindo frequência máxima ≥ 2',
      criterioAdequacao:
        'Quando todos os valores ocorrem apenas uma vez, a moda é declarada inexistente. Se houver empate na maior frequência, todas as modas são preservadas.',
      limitesInterpretacao:
        'Em valores contínuos ou monetários muito variados, frequentemente não há repetição exata; a ausência de moda é esperada e informada.',
    },
    MIN_MAX_AMPLITUDE: {
      codigo: 'MIN_MAX_AMPLITUDE',
      titulo: 'Mínimo, Máximo e Amplitude',
      oQueMede:
        'Menor observação (mínimo), maior observação (máximo) e a distância total entre elas (amplitude).',
      formula: 'Amplitude = máximo − mínimo',
      criterioAdequacao: 'Calculada sempre que n ≥ 1 (para n = 1, amplitude = 0).',
      limitesInterpretacao:
        'Depende apenas dos dois extremos observados; um único dia excepcional altera toda a amplitude sem refletir os demais períodos.',
    },
    VARIANCIA_POPULACIONAL: {
      codigo: 'VARIANCIA_POPULACIONAL',
      titulo: 'Variância populacional (σ²)',
      oQueMede:
        'Média dos desvios quadráticos em relação à média aritmética de todo o conjunto observado no recorte selecionado.',
      formula: 'σ² = Σ (xᵢ − μ)² / n',
      criterioAdequacao:
        'Calculada para n ≥ 1 (para n = 1, σ² = 0). Utiliza divisor n (populacional) para descrever exatamente o conjunto selecionado.',
      limitesInterpretacao:
        'A unidade é elevada ao quadrado (ex.: R$² ou un²), servindo principalmente como base para o desvio padrão.',
    },
    DESVIO_PADRAO_POPULACIONAL: {
      codigo: 'DESVIO_PADRAO_POPULACIONAL',
      titulo: 'Desvio padrão populacional (σ)',
      oQueMede:
        'Dispersão média típica dos períodos observados em torno da média, na mesma unidade da variável analisada.',
      formula: 'σ = √[ Σ (xᵢ − μ)² / n ]',
      criterioAdequacao:
        'Calculado pela fórmula populacional (divisor n) conforme convenção do MVP, sempre com n ≥ 1.',
      limitesInterpretacao:
        'Não pressupõe distribuição Normal nem serve isoladamente para construir intervalos de confiança ou previsões.',
    },
    COEFICIENTE_VARIACAO: {
      codigo: 'COEFICIENTE_VARIACAO',
      titulo: 'Coeficiente de variação (CV %)',
      oQueMede:
        'Medida relativa da dispersão em percentual da média, permitindo comparar variabilidade entre séries de escalas diferentes.',
      formula: 'CV = (σ / μ) × 100',
      criterioAdequacao:
        'Requer n ≥ 2 e média estritamente maior que zero (μ > 0). Se μ = 0 ou n < 2, é exibido como indisponível sem divisão por zero.',
      limitesInterpretacao:
        'Quando μ é muito próximo de zero, o CV pode assumir percentuais elevados mesmo com oscilações pequenas em valor absoluto.',
    },
    QUARTIS_R7: {
      codigo: 'QUARTIS_R7',
      titulo: 'Quartis (Método R-7) e IIQ',
      oQueMede:
        'Pontos que dividem a série ordenada em quatro partes iguais: 25% (Q1), 50% (Q2/Mediana) e 75% (Q3), além do intervalo interquartil (IIQ = Q3 − Q1).',
      formula:
        'Índice h = (n − 1) × p; Q(p) = x⌊h⌋ + (h − ⌊h⌋) × (x⌈h⌉ − x⌊h⌋) para p ∈ {0,25; 0,50; 0,75}',
      criterioAdequacao:
        'Calculados numericamente para n ≥ 1 pelo método padrão R-7 (interpolação linear).',
      limitesInterpretacao:
        'Com poucas observações (n < 5), os quartis coincidem ou interpolam poucos pontos; por isso o diagrama de caixa exige n ≥ 5.',
    },
    PRECO_EFETIVO: {
      codigo: 'PRECO_EFETIVO',
      titulo: 'Preço efetivo praticado',
      oQueMede:
        'Preço líquido efetivamente realizado por unidade do produto após descontos concedidos nos itens de venda válidas.',
      formula:
        'Por item: ((quantidade × preço_unitário) − desconto_total) ÷ quantidade | Por período: Σ subtotais ÷ Σ quantidades',
      criterioAdequacao:
        'Disponível apenas para períodos com quantidade vendida > 0. Produtos de unidades distintas nunca têm preços combinados; períodos sem venda não viram zero.',
      limitesInterpretacao:
        'Reflete o mix de descontos e volumes no período; não mede margem de lucro nem custo de reposição.',
    },
    HISTOGRAMA: {
      codigo: 'HISTOGRAMA',
      titulo: 'Histograma de frequências',
      oQueMede:
        'Distribuição de quantas observações da série caíram em cada faixa numérica (intervalo/bin) dentro do período.',
      formula: 'Regra de Sturges: k = clamp(⌈log₂(n) + 1⌉, 4, 10) faixas de igual amplitude',
      criterioAdequacao:
        'Exibido somente quando n ≥ 6 e amplitude > 0 (com pelo menos 2 valores distintos). Para unidades inteiras ("un") de pequena amplitude, as faixas usam passos inteiros.',
      limitesInterpretacao:
        'Mudanças no número de intervalos podem alterar o desenho visual; avalie em conjunto com mediana e quartis.',
    },
    BOX_PLOT: {
      codigo: 'BOX_PLOT',
      titulo: 'Diagrama de caixa (Box Plot)',
      oQueMede:
        'Resumo visual da posição e dispersão: extremos reais (mínimo e máximo), caixa do 1º ao 3º quartil (Q1–Q3 R-7) e linha da mediana (Q2).',
      formula:
        'Extremos reais [mín, máx] + caixa [Q1, Q3] + mediana Q2; candidatos atípicos sinalizados por Q1 − 1,5·IIQ e Q3 + 1,5·IIQ',
      criterioAdequacao:
        'Exibido somente quando n ≥ 5 e amplitude > 0. Valores atípicos nunca são removidos automaticamente dos cálculos ou dos extremos.',
      limitesInterpretacao:
        'Permite comparar dispersão entre produtos da mesma unidade ou faturamento; não remove nem descarta eventos reais de venda.',
    },
    COBERTURA_ZEROS: {
      codigo: 'COBERTURA_ZEROS',
      titulo: 'Cobertura temporal e preenchimento de zeros',
      oQueMede:
        'Diferencia dias/períodos realmente sem vendas (zero confirmado), dias em que o estabelecimento não funciona e lacunas sem registro confiável.',
      formula:
        'Zero confirmado ⇔ dia/período de funcionamento com vendas = 0 e 100% coberto por registro manual declarado ou lote histórico completo',
      criterioAdequacao:
        'Dias não operacionais e datas sem cobertura confirmada permanecem ausentes (nunca viram 0). Em semana/mês, intervalos com cobertura parcial são marcados como incompletos.',
      limitesInterpretacao:
        'Sem declarar o início do registro manual completo ou importar lotes com completude confirmada, períodos sem venda não entram como zero para evitar subestimar média e elevar dispersão artificialmente.',
    },
    PADRAO_TEMPORAL: {
      codigo: 'PADRAO_TEMPORAL',
      titulo: 'Padrões por dia da semana e mês',
      oQueMede:
        'Comparação descritiva do desempenho observado entre dias habituais da semana (seg–dom) e entre os meses-calendário presentes no intervalo.',
      formula:
        'Agregação descritiva das observações válidas por dia da semana e por mês no fuso America/Fortaleza',
      criterioAdequacao:
        'Dias sem funcionamento habitual não são comparados como zeros operacionais. Meses exibem o total ou preço ponderado observado com indicação de cobertura.',
      limitesInterpretacao:
        'Análises descritivas não provam causalidade nem geram previsão. Sazonalidade anual (RF-036, evolução futura) requer ao menos 2 ciclos anuais completos e comparáveis (3+ preferíveis).',
    },
  };

export interface CategoriaOpcaoAnalise {
  id: string;
  nome: string;
  ativo: boolean;
}

export interface ProdutoOpcaoAnalise {
  id: string;
  codigoReferencia: string;
  nome: string;
  categoriaId: string | null;
  categoriaNome: string;
  unidadeMedida: UnidadeMedida;
  ativo: boolean;
  temHistoricoVendas: boolean;
}

export interface OpcoesFiltroAnalise {
  categorias: CategoriaOpcaoAnalise[];
  produtos: ProdutoOpcaoAnalise[];
}

export interface FiltroAnaliseEstatistica {
  dataInicio: string;
  dataFim: string;
  modoSelecao: ModoSelecaoProdutos;
  categoriaFiltro: string; // 'TODAS' | 'SEM_CATEGORIA' | categoriaId
  produtoIds: string[];
  variavel: VariavelAnalise;
  agrupamento: AgrupamentoTemporal;
}

export interface ProdutoBaseAnalise {
  id: string;
  codigoReferencia: string;
  nome: string;
  categoriaId: string | null;
  categoriaNome: string;
  unidadeMedida: UnidadeMedida;
  ativo: boolean;
}

export interface DiaCalendarioAnalise {
  dataDia: string;
  diaSemana: number; // 0=Dom .. 6=Sab
  noFuturo: boolean;
  funciona: boolean | null;
  cobertoManual: boolean;
  cobertoImport: boolean;
  diaCoberto: boolean;
}

export interface AgregadoDiarioProduto {
  dataDia: string;
  produtoId: string;
  quantidade: number;
  faturamento: number;
  vendasDistintas: number;
  itensCount: number;
}

export interface LoteHistoricoPeriodo {
  id: string;
  nomeArquivo: string;
  periodoCobertoInicio: string;
  periodoCobertoFim: string;
  historicoCompleto: boolean;
}

export interface BaseAnaliseEstatistica {
  periodo: {
    dataInicio: string;
    dataFim: string;
    hojeFortaleza: string;
    fusoHorario: 'America/Fortaleza';
    moeda: 'BRL';
    coberturaManualDesde: string | null;
  };
  resumoVendas: {
    vendasValidasPeriodo: number;
    vendasValidasRecorte: number;
    vendasManuaisRecorte: number;
    vendasImportadasRecorte: number;
    vendasCanceladasPeriodo: number;
  };
  produtos: ProdutoBaseAnalise[];
  diasCalendario: DiaCalendarioAnalise[];
  agregadosDiarios: AgregadoDiarioProduto[];
  lotesHistoricos: LoteHistoricoPeriodo[];
}

export type StatusPontoSerieAnalitica =
  | 'COBERTO'
  | 'COBERTO_ZERO'
  | 'INCOMPLETO_COM_DADOS'
  | 'NAO_OPERACIONAL'
  | 'SEM_COBERTURA'
  | 'FUTURO'
  | 'SEM_VENDA_PRECO';

export interface PontoSerieAnalitica {
  bucketChave: string;
  rotulo: string;
  periodoInicio: string;
  periodoFim: string;
  valor: number | null;
  quantidadeBruta: number;
  faturamentoBruto: number;
  vendasDistintas: number;
  status: StatusPontoSerieAnalitica;
  diasFuncionamento: number;
  diasFuncionamentoCobertos: number;
  diasSemProgramacao: number;
  incluidoNasMedidas: boolean;
}

export interface ResultadoModa {
  tipo: 'UNICA' | 'MULTIPLA' | 'INEXISTENTE';
  valores: number[];
  frequenciaMaxima: number;
  motivo: string | null;
}

export interface QuartisR7 {
  q1: number;
  q2: number;
  q3: number;
  iiq: number;
}

export interface CoeficienteVariacaoResultado {
  disponivel: boolean;
  valorPercentual: number | null;
  motivoIndisponibilidade: string | null;
}

export interface MedidasDescritivas {
  n: number;
  soma: number | null;
  media: number | null;
  mediana: number | null;
  moda: ResultadoModa;
  minimo: number | null;
  maximo: number | null;
  amplitude: number | null;
  varianciaPopulacional: number | null;
  desvioPadraoPopulacional: number | null;
  coeficienteVariacao: CoeficienteVariacaoResultado;
  quartisR7: QuartisR7 | null;
}

export interface HistogramaBin {
  inicio: number;
  fim: number;
  incluiLimiteSuperior: boolean;
  rotulo: string;
  frequencia: number;
  percentual: number;
}

export interface HistogramaResultado {
  adequado: boolean;
  motivoInadequacao: string | null;
  n: number;
  criterioUtilizado: string;
  bins: HistogramaBin[];
}

export interface BoxPlotResultado {
  adequado: boolean;
  motivoInadequacao: string | null;
  n: number;
  criterioUtilizado: string;
  minimo: number | null;
  q1: number | null;
  mediana: number | null;
  q3: number | null;
  maximo: number | null;
  iiq: number | null;
  limiteInferiorTukey: number | null;
  limiteSuperiorTukey: number | null;
  outliersInferiores: number[];
  outliersSuperiores: number[];
}

export interface SerieAnalitica {
  id: string;
  nome: string;
  codigoReferencia: string | null;
  ativo: boolean;
  tipoSerie: 'PRODUTO' | 'AGREGADO_COMPATIVEL';
  unidadeExibicao: UnidadeMedida | 'BRL';
  pontos: PontoSerieAnalitica[];
  valoresObservados: number[];
  periodosIncompletosExcluidos: number;
  baseParcialSemCoberturaCompleta: boolean;
  medidas: MedidasDescritivas;
  histograma: HistogramaResultado;
  boxPlot: BoxPlotResultado;
}

export interface PadraoDiaSemanaItem {
  diaSemana: number; // 1..6, 0 (Seg..Dom)
  nomeCurto: string;
  nomeCompleto: string;
  ocorrenciasNoPeriodo: number;
  ocorrenciasOperacionais: number;
  ocorrenciasCobertas: number;
  ocorrenciasSemFuncionamento: number;
  nObservacoes: number;
  total: number | null;
  media: number | null;
  mediana: number | null;
  minimo: number | null;
  maximo: number | null;
  situacao: 'OPERACIONAL_COBERTO' | 'COBERTURA_PARCIAL' | 'NAO_OPERACIONAL' | 'SEM_DADOS';
}

export interface PadraoMensalItem {
  mesChave: string; // YYYY-MM
  rotulo: string;
  diasFuncionamento: number;
  diasFuncionamentoCobertos: number;
  diasSemProgramacao: number;
  valor: number | null;
  status: StatusPontoSerieAnalitica;
  incluidoComoCompleto: boolean;
}

export interface GrupoAnaliseCompativel {
  id: string;
  titulo: string;
  subtitulo: string;
  unidadeExibicao: UnidadeMedida | 'BRL';
  unidadeProduto: UnidadeMedida | null;
  produtosComponentes: ProdutoBaseAnalise[];
  seriePrincipal: SerieAnalitica;
  seriesIndividuais: SerieAnalitica[];
  padraoDiaSemana: PadraoDiaSemanaItem[];
  padraoMensal: PadraoMensalItem[];
}

export interface CoberturaAnaliseResumo {
  diasNoPeriodo: number;
  diasAteHoje: number;
  diasFuncionamento: number;
  diasFuncionamentoCobertos: number;
  diasSemFuncionamento: number;
  diasSemProgramacao: number;
  diasSemCobertura: number;
  coberturaManualDesde: string | null;
  lotesCompletosNoPeriodo: number;
  lotesIncompletosNoPeriodo: number;
  temCoberturaCompleta: boolean;
  temCoberturaParcial: boolean;
  ciclosAnuaisCompletos: number;
}

export interface ResultadoAnaliseEstatistica {
  filtroAplicado: FiltroAnaliseEstatistica;
  periodo: BaseAnaliseEstatistica['periodo'];
  resumoVendas: BaseAnaliseEstatistica['resumoVendas'];
  cobertura: CoberturaAnaliseResumo;
  unidadesPresentes: UnidadeMedida[];
  possuiUnidadesIncompativeis: boolean;
  avisos: string[];
  grupos: GrupoAnaliseCompativel[];
}

const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;

export function calcularDiasInclusivosAnalise(dataInicioISO: string, dataFimISO: string): number {
  const [y1, m1, d1] = dataInicioISO.split('-').map(Number);
  const [y2, m2, d2] = dataFimISO.split('-').map(Number);
  const t1 = Date.UTC(y1, m1 - 1, d1);
  const t2 = Date.UTC(y2, m2 - 1, d2);
  return Math.max(1, Math.round((t2 - t1) / 86_400_000) + 1);
}

export const filtroAnaliseSchema = z
  .object({
    dataInicio: z.string().regex(isoDateRegex, 'Informe a data inicial no formato AAAA-MM-DD.'),
    dataFim: z.string().regex(isoDateRegex, 'Informe a data final no formato AAAA-MM-DD.'),
    modoSelecao: z.enum(MODOS_SELECAO_PRODUTOS),
    categoriaFiltro: z.string().min(1),
    produtoIds: z.array(z.string().uuid('Identificador de produto inválido.')),
    variavel: z.enum(VARIAVEIS_ANALISE),
    agrupamento: z.enum(AGRUPAMENTOS_TEMPORAIS),
  })
  .superRefine((val, ctx) => {
    if (val.dataInicio > val.dataFim) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'A data inicial não pode ser posterior à data final.',
        path: ['dataInicio'],
      });
    }
    if (calcularDiasInclusivosAnalise(val.dataInicio, val.dataFim) > 1828) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'O intervalo máximo permitido por consulta é de 5 anos (1.827 dias).',
        path: ['dataFim'],
      });
    }
    if (val.modoSelecao === 'UM' && val.produtoIds.length !== 1) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Selecione exatamente um produto para o modo de produto único.',
        path: ['produtoIds'],
      });
    }
    if (val.modoSelecao === 'VARIOS' && val.produtoIds.length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Selecione pelo menos um produto para comparar.',
        path: ['produtoIds'],
      });
    }
  });

export function obterIntervaloPresetAnalise(
  preset: Exclude<PresetPeriodoAnalise, 'PERSONALIZADO'>,
  agora: Date = new Date(),
): { dataInicio: string; dataFim: string } {
  const hoje = obterDataAtualFortalezaISO(agora);
  switch (preset) {
    case 'ULTIMOS_30_DIAS':
      return { dataInicio: somarDiasISO(hoje, -29), dataFim: hoje };
    case 'ULTIMOS_90_DIAS':
      return { dataInicio: somarDiasISO(hoje, -89), dataFim: hoje };
    case 'ULTIMOS_12_MESES':
      return { dataInicio: somarDiasISO(hoje, -364), dataFim: hoje };
  }
}

export function obterInicioSemanaSegundaISO(dataISO: string): string {
  const [y, m, d] = dataISO.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const dow = dt.getUTCDay();
  const diff = dow === 0 ? -6 : 1 - dow;
  dt.setUTCDate(dt.getUTCDate() + diff);
  return dt.toISOString().slice(0, 10);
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

export function formatarRotuloBucketAnalise(
  periodoInicio: string,
  periodoFim: string,
  agrupamento: AgrupamentoTemporal,
): string {
  if (agrupamento === 'DAY') {
    const [, m, d] = periodoInicio.split('-');
    return `${d}/${m}`;
  }
  if (agrupamento === 'WEEK') {
    const [, m1, d1] = periodoInicio.split('-');
    const [, m2, d2] = periodoFim.split('-');
    return periodoInicio === periodoFim ? `${d1}/${m1}` : `${d1}/${m1}–${d2}/${m2}`;
  }
  const [ano, mes] = periodoInicio.split('-').map(Number);
  const nomeMes = MESES_CURTOS_PT[(mes - 1) % 12] ?? String(mes).padStart(2, '0');
  return `${nomeMes}/${ano}`;
}

export function formatarIntervaloBucketAnalise(periodoInicio: string, periodoFim: string): string {
  if (periodoInicio === periodoFim) {
    return formatarDataBR(periodoInicio);
  }
  return `${formatarDataBR(periodoInicio)} a ${formatarDataBR(periodoFim)}`;
}

export function formatarValorVariavelAnalise(
  valor: number | null | undefined,
  variavel: VariavelAnalise,
  unidadeProduto: UnidadeMedida | null,
): string {
  if (valor === null || valor === undefined || !Number.isFinite(valor)) {
    return '—';
  }
  if (variavel === 'FATURAMENTO') {
    return new Intl.NumberFormat('pt-BR', {
      style: 'currency',
      currency: 'BRL',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(valor);
  }
  if (variavel === 'PRECO_EFETIVO') {
    const moeda = new Intl.NumberFormat('pt-BR', {
      style: 'currency',
      currency: 'BRL',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(valor);
    return unidadeProduto ? `${moeda}/${unidadeProduto}` : moeda;
  }
  const casas = unidadeProduto === 'un' ? 2 : 3;
  const formatted = new Intl.NumberFormat('pt-BR', {
    minimumFractionDigits: 0,
    maximumFractionDigits: casas,
  }).format(valor);
  return unidadeProduto ? `${formatted} ${unidadeProduto}` : formatted;
}
