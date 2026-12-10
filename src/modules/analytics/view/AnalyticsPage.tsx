import {
  AlertTriangle,
  BarChart3,
  BookOpen,
  CalendarRange,
  HelpCircle,
  Info,
  Layers,
  RefreshCw,
  Search,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { useAnalyticsController } from '@/modules/analytics/controller/useAnalyticsController';
import {
  AGRUPAMENTO_TEMPORAL_META,
  AGRUPAMENTOS_TEMPORAIS,
  MODOS_SELECAO_PRODUTOS,
  PRESET_PERIODO_ANALISE_META,
  PRESETS_PERIODO_ANALISE,
  VARIAVEL_ANALISE_META,
  VARIAVEIS_ANALISE,
  formatarIntervaloBucketAnalise,
  formatarValorVariavelAnalise,
  type CodigoExplicacaoEstatistica,
  type GrupoAnaliseCompativel,
  type PadraoDiaSemanaItem,
  type SerieAnalitica,
  type VariavelAnalise,
} from '@/modules/analytics/model/analytics.types';
import {
  BoxPlotAnaliseChart,
  HistogramaAnaliseChart,
  PadraoDiaSemanaChart,
  PadraoMensalChart,
  SerieTemporalAnaliseChart,
  descreverStatusPontoAnalise,
} from '@/modules/analytics/view/AnalyticsCharts';
import { StatExplanationDialog } from '@/modules/analytics/view/StatExplanationDialog';
import { useEstablishmentController } from '@/modules/establishment/controller/useEstablishmentController';
import type { UnidadeMedida } from '@/modules/products/model/product.types';
import { Alert, AlertDescription, AlertTitle } from '@/shared/components/ui/alert';
import { Button } from '@/shared/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/shared/components/ui/card';
import { Input } from '@/shared/components/ui/input';
import { Label } from '@/shared/components/ui/label';
import { cn } from '@/shared/utils/cn';
import { formatarDataBR } from '@/shared/utils/date';

const MODO_SELECAO_LABEL: Record<(typeof MODOS_SELECAO_PRODUTOS)[number], string> = {
  TODOS: 'Todos os produtos',
  UM: 'Um produto',
  VARIOS: 'Vários produtos',
};

function formatarListaModa(
  valores: ReadonlyArray<number>,
  tipo: 'UNICA' | 'MULTIPLA' | 'INEXISTENTE',
  frequenciaMaxima: number,
  motivo: string | null,
  variavel: VariavelAnalise,
  unidadeProduto: UnidadeMedida | null,
): string {
  if (tipo === 'INEXISTENTE' || valores.length === 0) {
    return motivo ?? 'Inexistente (nenhum valor se repete)';
  }
  const formatados = valores.map((v) => formatarValorVariavelAnalise(v, variavel, unidadeProduto));
  return `${formatados.join(' · ')} (${frequenciaMaxima}x cada)`;
}

function formatarVariancia(
  valor: number | null,
  variavel: VariavelAnalise,
  unidadeProduto: UnidadeMedida | null,
): string {
  if (valor === null || !Number.isFinite(valor)) return '—';
  const num = new Intl.NumberFormat('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
  }).format(valor);
  if (variavel === 'FATURAMENTO') return `${num} (R$²)`;
  if (variavel === 'PRECO_EFETIVO') return `${num} ((R$/${unidadeProduto ?? 'un'})²)`;
  return `${num} (${unidadeProduto ?? 'un'}²)`;
}

function descreverSituacaoDiaSemana(situacao: PadraoDiaSemanaItem['situacao']): string {
  switch (situacao) {
    case 'OPERACIONAL_COBERTO':
      return 'Operacional coberto';
    case 'COBERTURA_PARCIAL':
      return 'Cobertura parcial';
    case 'NAO_OPERACIONAL':
      return 'Não funciona';
    case 'SEM_DADOS':
      return 'Sem cobertura';
  }
}

interface GrupoAnaliseSectionProps {
  grupo: GrupoAnaliseCompativel;
  variavel: VariavelAnalise;
  agrupamento: (typeof AGRUPAMENTOS_TEMPORAIS)[number];
  ciclosAnuaisCompletos: number;
  onOpenExplanation: (codigo: CodigoExplicacaoEstatistica) => void;
}

function GrupoAnaliseSection({
  grupo,
  variavel,
  agrupamento,
  ciclosAnuaisCompletos,
  onOpenExplanation,
}: GrupoAnaliseSectionProps) {
  const [inspectedSerieId, setInspectedSerieId] = useState<string>(grupo.seriePrincipal.id);
  const [chartPlotMode, setChartPlotMode] = useState<'COMPARATIVO' | 'GRUPO' | 'INDIVIDUAIS'>(
    grupo.seriesIndividuais.length > 1 ? 'COMPARATIVO' : 'GRUPO',
  );

  const allSeries = useMemo<SerieAnalitica[]>(() => {
    if (grupo.seriesIndividuais.length <= 1) {
      return [grupo.seriePrincipal];
    }
    return [grupo.seriePrincipal, ...grupo.seriesIndividuais];
  }, [grupo]);

  const inspectedSerie = useMemo(
    () => allSeries.find((s) => s.id === inspectedSerieId) ?? grupo.seriePrincipal,
    [allSeries, inspectedSerieId, grupo.seriePrincipal],
  );

  const chartSeries = useMemo<SerieAnalitica[]>(() => {
    if (grupo.seriesIndividuais.length <= 1 || chartPlotMode === 'GRUPO') {
      return [grupo.seriePrincipal];
    }
    if (chartPlotMode === 'INDIVIDUAIS') {
      return grupo.seriesIndividuais.slice(0, 6);
    }
    return [grupo.seriePrincipal, ...grupo.seriesIndividuais.slice(0, 5)];
  }, [grupo, chartPlotMode]);

  const boxPlotCandidates = useMemo(() => {
    if (grupo.seriesIndividuais.length <= 1) {
      return [grupo.seriePrincipal];
    }
    return [grupo.seriePrincipal, ...grupo.seriesIndividuais];
  }, [grupo]);

  const hasAnyBoxPlot = boxPlotCandidates.some((s) => s.boxPlot.adequado);

  const m = inspectedSerie.medidas;
  const unidade = grupo.unidadeProduto;

  const outlierCount =
    inspectedSerie.boxPlot.outliersInferiores.length +
    inspectedSerie.boxPlot.outliersSuperiores.length;

  return (
    <Card className="overflow-hidden">
      <CardHeader className="border-b border-border bg-secondary/20">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Layers className="h-4 w-4 text-primary" aria-hidden="true" />
              <CardTitle className="text-lg">{grupo.titulo}</CardTitle>
            </div>
            <CardDescription>{grupo.subtitulo}</CardDescription>
            <p className="text-xs text-muted-foreground font-mono tabular-nums">
              {grupo.produtosComponentes.length} produto(s) compatível(is) · Unidade{' '}
              {grupo.unidadeExibicao} · {AGRUPAMENTO_TEMPORAL_META[agrupamento].rotulo} · n = {m.n}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {allSeries.length > 1 && (
              <div className="flex items-center gap-2">
                <Label
                  htmlFor={`serie-select-${grupo.id}`}
                  className="text-xs text-muted-foreground whitespace-nowrap"
                >
                  Série inspecionada:
                </Label>
                <select
                  id={`serie-select-${grupo.id}`}
                  value={inspectedSerie.id}
                  onChange={(e) => setInspectedSerieId(e.target.value)}
                  className="h-8 rounded-md border border-input bg-background px-2.5 text-xs text-foreground"
                >
                  {allSeries.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.nome} (n={s.medidas.n})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onOpenExplanation('COBERTURA_ZEROS')}
              className="h-8 text-xs"
            >
              <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Regras de cobertura</span>
            </Button>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-8 pt-6">
        {/* 1. Série Temporal */}
        <section aria-labelledby={`serie-titulo-${grupo.id}`} className="space-y-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 id={`serie-titulo-${grupo.id}`} className="text-sm font-semibold text-foreground">
                Série temporal observada
              </h3>
              <p className="text-xs text-muted-foreground">
                Períodos não operacionais e datas sem cobertura permanecem ausentes (lacuna no
                gráfico, nunca zero).
                {inspectedSerie.periodosIncompletosExcluidos > 0 &&
                  ` ${inspectedSerie.periodosIncompletosExcluidos} período(s) parcial(is) excluído(s) das medidas descritivas.`}
              </p>
            </div>

            {grupo.seriesIndividuais.length > 1 && (
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'COMPARATIVO', label: 'Grupo + produtos' },
                    { id: 'GRUPO', label: 'Somente grupo' },
                    { id: 'INDIVIDUAIS', label: 'Somente produtos' },
                  ] as const
                ).map((opt) => (
                  <Button
                    key={opt.id}
                    type="button"
                    size="sm"
                    variant={chartPlotMode === opt.id ? 'default' : 'outline'}
                    onClick={() => setChartPlotMode(opt.id)}
                    className="h-7 px-2.5 text-xs"
                  >
                    {opt.label}
                  </Button>
                ))}
              </div>
            )}
          </div>

          {grupo.seriesIndividuais.length > 5 && chartPlotMode !== 'GRUPO' && (
            <p className="text-xs text-muted-foreground">
              Visualização comparativa limitada às primeiras séries do grupo para legibilidade. As
              medidas abaixo consideram o conjunto completo selecionado.
            </p>
          )}

          <div className="rounded-md border border-border bg-background p-3">
            <SerieTemporalAnaliseChart
              series={chartSeries}
              variavel={variavel}
              unidadeProduto={unidade}
              agrupamento={agrupamento}
            />
          </div>
        </section>

        {/* 2. Estatística Descritiva */}
        <section aria-labelledby={`medidas-titulo-${grupo.id}`} className="space-y-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3
                id={`medidas-titulo-${grupo.id}`}
                className="text-sm font-semibold text-foreground"
              >
                Estatística descritiva — {inspectedSerie.nome}
              </h3>
              <p className="text-xs text-muted-foreground font-mono tabular-nums">
                Observações válidas incluídas: n = {m.n}
                {inspectedSerie.baseParcialSemCoberturaCompleta
                  ? ' · Base parcial sem cobertura completa (somente períodos com movimento observado)'
                  : ''}
              </p>
            </div>
            {variavel === 'PRECO_EFETIVO' && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onOpenExplanation('PRECO_EFETIVO')}
                className="h-7 text-xs"
              >
                <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Como o preço efetivo é calculado</span>
              </Button>
            )}
          </div>

          {m.n === 0 ? (
            <Alert>
              <Info className="h-4 w-4" aria-hidden="true" />
              <AlertTitle>Sem observações válidas para estatística descritiva</AlertTitle>
              <AlertDescription>
                Nenhum período no intervalo possui cobertura confirmada ou vendas válidas para
                calcular medidas desta série.
              </AlertDescription>
            </Alert>
          ) : (
            <div className="overflow-x-auto rounded-md border border-border">
              <table className="w-full text-sm">
                <thead className="bg-secondary/40 text-xs text-muted-foreground">
                  <tr>
                    <th className="px-4 py-2.5 text-left font-medium">Medida / Indicador</th>
                    <th className="px-4 py-2.5 text-right font-medium">Valor apurado</th>
                    <th className="px-4 py-2.5 text-left font-medium">Critério e convenção</th>
                    <th className="px-4 py-2.5 text-right font-medium">Fórmula</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  <tr>
                    <td className="px-4 py-2.5 font-medium text-foreground">
                      Observações válidas (n)
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-foreground">
                      {m.n}
                    </td>
                    <td className="px-4 py-2.5 text-xs text-muted-foreground">
                      Períodos com registro válido ou zero operacional confirmado
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-7 px-2 text-xs"
                        onClick={() => onOpenExplanation('COBERTURA_ZEROS')}
                        aria-label="Explicação sobre observações e zeros"
                      >
                        <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                    </td>
                  </tr>

                  {variavel !== 'PRECO_EFETIVO' && (
                    <tr>
                      <td className="px-4 py-2.5 font-medium text-foreground">Total acumulado</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums font-semibold text-foreground">
                        {formatarValorVariavelAnalise(m.soma, variavel, unidade)}
                      </td>
                      <td className="px-4 py-2.5 text-xs text-muted-foreground">
                        Σ xᵢ sobre observações incluídas (apenas vendas COMPLETED)
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-xs text-muted-foreground">
                        Σ xᵢ
                      </td>
                    </tr>
                  )}

                  <tr>
                    <td className="px-4 py-2.5 font-medium text-foreground">
                      Média aritmética (μ)
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums font-semibold text-foreground">
                      {formatarValorVariavelAnalise(m.media, variavel, unidade)}
                    </td>
                    <td className="px-4 py-2.5 text-xs text-muted-foreground">
                      Total dividido por n observações válidas
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-7 px-2 text-xs"
                        onClick={() => onOpenExplanation('MEDIA')}
                        aria-label="Explicação da média aritmética"
                      >
                        <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                    </td>
                  </tr>

                  <tr>
                    <td className="px-4 py-2.5 font-medium text-foreground">Mediana (Q2)</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums font-semibold text-foreground">
                      {formatarValorVariavelAnalise(m.mediana, variavel, unidade)}
                    </td>
                    <td className="px-4 py-2.5 text-xs text-muted-foreground">
                      Valor central da série ordenada (quartil R-7, p = 0,50)
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-7 px-2 text-xs"
                        onClick={() => onOpenExplanation('MEDIANA')}
                        aria-label="Explicação da mediana"
                      >
                        <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                    </td>
                  </tr>

                  <tr>
                    <td className="px-4 py-2.5 font-medium text-foreground">Moda</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-foreground">
                      {formatarListaModa(
                        m.moda.valores,
                        m.moda.tipo,
                        m.moda.frequenciaMaxima,
                        m.moda.motivo,
                        variavel,
                        unidade,
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-xs text-muted-foreground">
                      Exige frequência ≥ 2; preserva empates multimodais
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-7 px-2 text-xs"
                        onClick={() => onOpenExplanation('MODA')}
                        aria-label="Explicação da moda"
                      >
                        <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                    </td>
                  </tr>

                  <tr>
                    <td className="px-4 py-2.5 font-medium text-foreground">
                      Mínimo / Máximo / Amplitude
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-foreground">
                      {formatarValorVariavelAnalise(m.minimo, variavel, unidade)} ·{' '}
                      {formatarValorVariavelAnalise(m.maximo, variavel, unidade)} ·{' '}
                      <span className="font-semibold">
                        {formatarValorVariavelAnalise(m.amplitude, variavel, unidade)}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-xs text-muted-foreground">
                      Extremos reais observados (amplitude = máx − mín)
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-7 px-2 text-xs"
                        onClick={() => onOpenExplanation('MIN_MAX_AMPLITUDE')}
                        aria-label="Explicação de mínimo, máximo e amplitude"
                      >
                        <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                    </td>
                  </tr>

                  <tr>
                    <td className="px-4 py-2.5 font-medium text-foreground">
                      Variância populacional (σ²)
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-foreground">
                      {formatarVariancia(m.varianciaPopulacional, variavel, unidade)}
                    </td>
                    <td className="px-4 py-2.5 text-xs text-muted-foreground">
                      Divisor populacional n sobre o conjunto selecionado
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-7 px-2 text-xs"
                        onClick={() => onOpenExplanation('VARIANCIA_POPULACIONAL')}
                        aria-label="Explicação da variância populacional"
                      >
                        <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                    </td>
                  </tr>

                  <tr>
                    <td className="px-4 py-2.5 font-medium text-foreground">
                      Desvio padrão populacional (σ)
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums font-semibold text-foreground">
                      {formatarValorVariavelAnalise(m.desvioPadraoPopulacional, variavel, unidade)}
                    </td>
                    <td className="px-4 py-2.5 text-xs text-muted-foreground">
                      Raiz da variância populacional (divisor n)
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-7 px-2 text-xs"
                        onClick={() => onOpenExplanation('DESVIO_PADRAO_POPULACIONAL')}
                        aria-label="Explicação do desvio padrão populacional"
                      >
                        <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                    </td>
                  </tr>

                  <tr>
                    <td className="px-4 py-2.5 font-medium text-foreground">
                      Coeficiente de variação (CV %)
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-foreground">
                      {m.coeficienteVariacao.disponivel &&
                      m.coeficienteVariacao.valorPercentual !== null
                        ? `${m.coeficienteVariacao.valorPercentual.toFixed(2).replace('.', ',')}%`
                        : `Indisponível`}
                    </td>
                    <td className="px-4 py-2.5 text-xs text-muted-foreground">
                      {m.coeficienteVariacao.disponivel
                        ? '(σ ÷ μ) × 100 — dispersão relativa à média'
                        : (m.coeficienteVariacao.motivoIndisponibilidade ?? 'Requer n ≥ 2 e μ > 0')}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-7 px-2 text-xs"
                        onClick={() => onOpenExplanation('COEFICIENTE_VARIACAO')}
                        aria-label="Explicação do coeficiente de variação"
                      >
                        <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                    </td>
                  </tr>

                  <tr>
                    <td className="px-4 py-2.5 font-medium text-foreground">
                      Quartis R-7 (Q1 · Q3 · IIQ)
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-foreground">
                      {m.quartisR7
                        ? `${formatarValorVariavelAnalise(m.quartisR7.q1, variavel, unidade)} · ${formatarValorVariavelAnalise(m.quartisR7.q3, variavel, unidade)} · IIQ ${formatarValorVariavelAnalise(m.quartisR7.iiq, variavel, unidade)}`
                        : '—'}
                    </td>
                    <td className="px-4 py-2.5 text-xs text-muted-foreground">
                      Interpolação linear R-7 (25%, 75% e distância interquartil)
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-7 px-2 text-xs"
                        onClick={() => onOpenExplanation('QUARTIS_R7')}
                        aria-label="Explicação dos quartis R-7"
                      >
                        <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* 3. Distribuição: Histograma e Box Plot */}
        <section className="grid gap-6 lg:grid-cols-2">
          <div className="rounded-md border border-border p-4 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-foreground">Histograma de frequências</h3>
                <p className="text-xs text-muted-foreground">
                  {inspectedSerie.nome} · {inspectedSerie.histograma.criterioUtilizado}
                </p>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 px-2 text-xs"
                onClick={() => onOpenExplanation('HISTOGRAMA')}
                aria-label="Explicação do histograma"
              >
                <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
              </Button>
            </div>

            {inspectedSerie.histograma.adequado ? (
              <HistogramaAnaliseChart
                histograma={inspectedSerie.histograma}
                variavel={variavel}
                unidadeProduto={unidade}
              />
            ) : (
              <div className="rounded-md border border-dashed border-border bg-secondary/20 p-5 text-sm text-muted-foreground">
                {inspectedSerie.histograma.motivoInadequacao ??
                  'Conjunto insuficiente para representar histograma com segurança.'}
              </div>
            )}
          </div>

          <div className="rounded-md border border-border p-4 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-foreground">
                  Diagrama de caixa (Box Plot)
                </h3>
                <p className="text-xs text-muted-foreground">
                  Quartis R-7, extremos reais [mín, máx] sem remoção automática de atípicos
                </p>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 px-2 text-xs"
                onClick={() => onOpenExplanation('BOX_PLOT')}
                aria-label="Explicação do diagrama de caixa"
              >
                <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
              </Button>
            </div>

            {hasAnyBoxPlot ? (
              <>
                <BoxPlotAnaliseChart
                  series={boxPlotCandidates}
                  variavel={variavel}
                  unidadeProduto={unidade}
                />
                {outlierCount > 0 && (
                  <p className="text-xs text-muted-foreground">
                    Em {inspectedSerie.nome}, {outlierCount} ponto(s) ficam além de 1,5 × IIQ pela
                    regra de Tukey e permanecem preservados nos extremos e medidas descritivas.
                  </p>
                )}
              </>
            ) : (
              <div className="rounded-md border border-dashed border-border bg-secondary/20 p-5 text-sm text-muted-foreground">
                {inspectedSerie.boxPlot.motivoInadequacao ??
                  'Conjunto insuficiente para exibir diagrama de caixa (exige n ≥ 5 e amplitude > 0).'}
              </div>
            )}
          </div>
        </section>

        {/* 4. Padrões temporais exploratórios */}
        <section aria-labelledby={`padroes-titulo-${grupo.id}`} className="space-y-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <h3
                id={`padroes-titulo-${grupo.id}`}
                className="text-sm font-semibold text-foreground"
              >
                Padrões temporais exploratórios (dia da semana e mês)
              </h3>
              <p className="text-xs text-muted-foreground">
                Comparação puramente descritiva no fuso America/Fortaleza. Não implica causalidade,
                previsão ou conclusão automática de sazonalidade anual (ciclos anuais completos no
                intervalo: <span className="font-mono">{ciclosAnuaisCompletos}</span>; RF-036 exige
                ≥ 2 ciclos completos comparáveis).
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-7 text-xs shrink-0"
              onClick={() => onOpenExplanation('PADRAO_TEMPORAL')}
            >
              <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Limites de interpretação</span>
            </Button>
          </div>

          <div className="grid gap-6 xl:grid-cols-2">
            {/* Dia da semana */}
            <div className="rounded-md border border-border p-4 space-y-4">
              <div>
                <h4 className="text-sm font-medium text-foreground">Por dia da semana</h4>
                <p className="text-xs text-muted-foreground">
                  Dias sem funcionamento habitual não são convertidos em zero operacional.
                </p>
              </div>
              <PadraoDiaSemanaChart
                itens={grupo.padraoDiaSemana}
                variavel={variavel}
                unidadeProduto={unidade}
              />
              <div className="overflow-x-auto rounded-md border border-border">
                <table className="w-full text-xs">
                  <thead className="bg-secondary/40 text-muted-foreground">
                    <tr>
                      <th className="px-3 py-2 text-left font-medium">Dia</th>
                      <th className="px-3 py-2 text-left font-medium">Situação</th>
                      <th className="px-3 py-2 text-right font-medium">Cobertos</th>
                      <th className="px-3 py-2 text-right font-medium">n</th>
                      <th className="px-3 py-2 text-right font-medium">Média</th>
                      <th className="px-3 py-2 text-right font-medium">Mediana</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {grupo.padraoDiaSemana.map((item) => (
                      <tr key={item.diaSemana}>
                        <td className="px-3 py-2 font-medium text-foreground">
                          {item.nomeCompleto}
                        </td>
                        <td className="px-3 py-2 text-muted-foreground">
                          {descreverSituacaoDiaSemana(item.situacao)}
                        </td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums text-muted-foreground">
                          {item.ocorrenciasCobertas}/{item.ocorrenciasOperacionais}
                        </td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums text-muted-foreground">
                          {item.nObservacoes}
                        </td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums text-foreground">
                          {item.situacao === 'NAO_OPERACIONAL'
                            ? 'Não funciona'
                            : formatarValorVariavelAnalise(item.media, variavel, unidade)}
                        </td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums text-foreground">
                          {item.situacao === 'NAO_OPERACIONAL'
                            ? 'Não funciona'
                            : formatarValorVariavelAnalise(item.mediana, variavel, unidade)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Mês-calendário */}
            <div className="rounded-md border border-border p-4 space-y-4">
              <div>
                <h4 className="text-sm font-medium text-foreground">Por mês-calendário</h4>
                <p className="text-xs text-muted-foreground">
                  Meses parciais aparecem sinalizados e não são zerados nos dias sem cobertura.
                </p>
              </div>
              <PadraoMensalChart
                itens={grupo.padraoMensal}
                variavel={variavel}
                unidadeProduto={unidade}
              />
              <div className="overflow-x-auto max-h-64 rounded-md border border-border">
                <table className="w-full text-xs">
                  <thead className="bg-secondary/40 text-muted-foreground">
                    <tr>
                      <th className="px-3 py-2 text-left font-medium">Mês</th>
                      <th className="px-3 py-2 text-right font-medium">Cobertura</th>
                      <th className="px-3 py-2 text-left font-medium">Status</th>
                      <th className="px-3 py-2 text-right font-medium">Valor apurado</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {grupo.padraoMensal.map((mes) => (
                      <tr key={mes.mesChave}>
                        <td className="px-3 py-2 font-medium text-foreground">{mes.rotulo}</td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums text-muted-foreground">
                          {mes.diasFuncionamentoCobertos}/{mes.diasFuncionamento}
                        </td>
                        <td className="px-3 py-2 text-muted-foreground">
                          {descreverStatusPontoAnalise(mes.status, mes.incluidoComoCompleto)}
                        </td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums text-foreground">
                          {formatarValorVariavelAnalise(mes.valor, variavel, unidade)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </section>
      </CardContent>
    </Card>
  );
}

export function AnalyticsPage() {
  const { establishment } = useEstablishmentController();
  const {
    preset,
    appliedFilter,
    draftInicio,
    draftFim,
    draftModoSelecao,
    draftCategoriaFiltro,
    draftProdutoIds,
    draftVariavel,
    draftAgrupamento,
    filterError,
    options,
    produtosDisponiveisPorCategoria,
    isLoadingOptions,
    optionsError,
    analysis,
    isLoadingAnalysis,
    isFetchingAnalysis,
    analysisError,
    selectPreset,
    updateDraftDates,
    updateCategoryFilter,
    updateModoSelecao,
    selectSingleProduct,
    toggleMultiProduct,
    selectAllVisibleMulti,
    clearMultiSelection,
    updateVariavel,
    updateAgrupamento,
    applyFilters,
    getExplanation,
    listExplanations,
    refreshAll,
  } = useAnalyticsController();

  const [activeExplanationCode, setActiveExplanationCode] =
    useState<CodigoExplicacaoEstatistica | null>(null);
  const [productSearch, setProductSearch] = useState('');

  const filteredMultiProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    if (!q) return produtosDisponiveisPorCategoria;
    return produtosDisponiveisPorCategoria.filter(
      (p) =>
        p.nome.toLowerCase().includes(q) ||
        p.codigoReferencia.toLowerCase().includes(q) ||
        p.categoriaNome.toLowerCase().includes(q),
    );
  }, [produtosDisponiveisPorCategoria, productSearch]);

  const allDefinitions = useMemo(() => listExplanations(), [listExplanations]);
  const activeDefinition = activeExplanationCode ? getExplanation(activeExplanationCode) : null;

  return (
    <div className="space-y-8">
      {/* Cabeçalho */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">
            Análise estatística e temporal
          </h1>
          <p className="text-sm text-muted-foreground">
            {establishment?.nome ?? 'Estabelecimento'} · Moeda{' '}
            <span className="font-mono">{establishment?.moeda ?? 'BRL'}</span> · Fuso{' '}
            <span className="font-mono">{establishment?.fusoHorario ?? 'America/Fortaleza'}</span> ·
            Estatística descritiva sobre vendas válidas
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setActiveExplanationCode('MEDIA')}
          >
            <BookOpen className="h-4 w-4" aria-hidden="true" />
            <span>Metodologia estatística</span>
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void refreshAll()}
            disabled={isFetchingAnalysis || isLoadingOptions}
          >
            <RefreshCw
              className={cn('h-4 w-4', isFetchingAnalysis && 'animate-spin')}
              aria-hidden="true"
            />
            <span>Atualizar análise</span>
          </Button>
        </div>
      </div>

      {/* Painel de filtros */}
      <Card>
        <CardHeader className="pb-4">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2">
              <CalendarRange className="h-4 w-4 text-primary" aria-hidden="true" />
              <CardTitle className="text-base">Parâmetros da análise</CardTitle>
            </div>
            <p className="text-xs font-mono tabular-nums text-muted-foreground">
              Recorte aplicado:{' '}
              {formatarIntervaloBucketAnalise(appliedFilter.dataInicio, appliedFilter.dataFim)} ·{' '}
              {VARIAVEL_ANALISE_META[appliedFilter.variavel].rotulo} ·{' '}
              {AGRUPAMENTO_TEMPORAL_META[appliedFilter.agrupamento].rotulo}
            </p>
          </div>
          <CardDescription>
            Explore um produto, vários produtos compatíveis ou todo o catálogo, ajustando variável,
            agrupamento temporal e janela de apuração.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-6">
          {/* Linha 1: Modo, Categoria, Variável, Agrupamento */}
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="space-y-3">
              <Label className="text-xs font-medium text-muted-foreground">
                Escopo de produtos
              </Label>
              <div className="flex flex-wrap gap-2">
                {MODOS_SELECAO_PRODUTOS.map((modo) => (
                  <Button
                    key={modo}
                    type="button"
                    size="sm"
                    variant={draftModoSelecao === modo ? 'default' : 'outline'}
                    onClick={() => updateModoSelecao(modo)}
                  >
                    {MODO_SELECAO_LABEL[modo]}
                  </Button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="filtro-categoria-analise">Categoria</Label>
              <select
                id="filtro-categoria-analise"
                value={draftCategoriaFiltro}
                onChange={(e) => updateCategoryFilter(e.target.value)}
                disabled={isLoadingOptions}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground"
              >
                <option value="TODAS">Todas as categorias</option>
                <option value="SEM_CATEGORIA">Sem categoria</option>
                {options.categorias.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.nome}
                    {cat.ativo ? '' : ' (inativa)'}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Seletor condicional de produto único ou múltiplo */}
          {draftModoSelecao === 'UM' && (
            <div className="space-y-2">
              <Label htmlFor="filtro-produto-unico">Produto selecionado</Label>
              <select
                id="filtro-produto-unico"
                value={draftProdutoIds[0] ?? ''}
                onChange={(e) => selectSingleProduct(e.target.value)}
                disabled={isLoadingOptions || produtosDisponiveisPorCategoria.length === 0}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground"
              >
                {produtosDisponiveisPorCategoria.length === 0 ? (
                  <option value="">Nenhum produto disponível nesta categoria</option>
                ) : (
                  produtosDisponiveisPorCategoria.map((prod) => (
                    <option key={prod.id} value={prod.id}>
                      {prod.nome} · {prod.codigoReferencia} · {prod.unidadeMedida}
                      {prod.ativo ? '' : ' [Inativo]'}
                    </option>
                  ))
                )}
              </select>
            </div>
          )}

          {draftModoSelecao === 'VARIOS' && (
            <div className="space-y-3 rounded-md border border-border bg-secondary/20 p-4">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-sm font-medium text-foreground">
                    Selecionar produtos ({draftProdutoIds.length} selecionado(s))
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Produtos de unidades incompatíveis serão automaticamente analisados em blocos
                    separados.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={selectAllVisibleMulti}
                    disabled={produtosDisponiveisPorCategoria.length === 0}
                  >
                    Selecionar todos visíveis
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={clearMultiSelection}
                    disabled={draftProdutoIds.length === 0}
                  >
                    Limpar seleção
                  </Button>
                </div>
              </div>

              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground"
                  aria-hidden="true"
                />
                <Input
                  type="text"
                  value={productSearch}
                  onChange={(e) => setProductSearch(e.target.value)}
                  placeholder="Filtrar lista por nome, código ou categoria..."
                  className="pl-9"
                  aria-label="Buscar produto para comparação"
                />
              </div>

              <div className="max-h-52 overflow-y-auto divide-y divide-border rounded-md border border-border bg-background">
                {filteredMultiProducts.length === 0 ? (
                  <p className="p-3 text-xs text-muted-foreground">
                    Nenhum produto encontrado para o filtro atual.
                  </p>
                ) : (
                  filteredMultiProducts.map((prod) => {
                    const checked = draftProdutoIds.includes(prod.id);
                    return (
                      <label
                        key={prod.id}
                        className="flex cursor-pointer items-center justify-between gap-3 px-3 py-2 text-sm hover:bg-secondary/30"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleMultiProduct(prod.id)}
                            className="h-4 w-4 rounded border-input text-primary"
                          />
                          <span className="truncate font-medium text-foreground">{prod.nome}</span>
                          <span className="text-xs font-mono text-muted-foreground shrink-0">
                            {prod.codigoReferencia}
                          </span>
                          {!prod.ativo && (
                            <span className="text-xs text-amber-700 shrink-0">Inativo</span>
                          )}
                        </div>
                        <span className="text-xs font-mono text-muted-foreground shrink-0">
                          {prod.categoriaNome} · {prod.unidadeMedida}
                        </span>
                      </label>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {/* Variável e Agrupamento */}
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="space-y-2">
              <Label className="text-xs font-medium text-muted-foreground">
                Variável analisada
              </Label>
              <div className="flex flex-wrap gap-2">
                {VARIAVEIS_ANALISE.map((v) => (
                  <Button
                    key={v}
                    type="button"
                    size="sm"
                    variant={draftVariavel === v ? 'default' : 'outline'}
                    onClick={() => updateVariavel(v)}
                  >
                    {VARIAVEL_ANALISE_META[v].rotulo}
                  </Button>
                ))}
              </div>
              <p className="text-xs text-muted-foreground">
                {VARIAVEL_ANALISE_META[draftVariavel].resumo}
              </p>
            </div>

            <div className="space-y-2">
              <Label className="text-xs font-medium text-muted-foreground">
                Agrupamento temporal
              </Label>
              <div className="flex flex-wrap gap-2">
                {AGRUPAMENTOS_TEMPORAIS.map((agr) => (
                  <Button
                    key={agr}
                    type="button"
                    size="sm"
                    variant={draftAgrupamento === agr ? 'default' : 'outline'}
                    onClick={() => updateAgrupamento(agr)}
                  >
                    {AGRUPAMENTO_TEMPORAL_META[agr].rotulo}
                  </Button>
                ))}
              </div>
              <p className="text-xs text-muted-foreground">
                {AGRUPAMENTO_TEMPORAL_META[draftAgrupamento].detalhe}
              </p>
            </div>
          </div>

          {/* Período */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              applyFilters();
            }}
            className="space-y-4 border-t border-border pt-4"
          >
            <div className="flex flex-wrap items-center gap-2">
              {PRESETS_PERIODO_ANALISE.map((p) => (
                <Button
                  key={p}
                  type="button"
                  size="sm"
                  variant={preset === p ? 'default' : 'outline'}
                  onClick={() => selectPreset(p)}
                >
                  {PRESET_PERIODO_ANALISE_META[p].rotulo}
                </Button>
              ))}
            </div>

            <div className="grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
              <div className="space-y-1.5">
                <Label htmlFor="analise-data-inicio">Data inicial</Label>
                <Input
                  id="analise-data-inicio"
                  type="date"
                  value={draftInicio}
                  onChange={(e) => updateDraftDates(e.target.value, draftFim)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="analise-data-fim">Data final</Label>
                <Input
                  id="analise-data-fim"
                  type="date"
                  value={draftFim}
                  onChange={(e) => updateDraftDates(draftInicio, e.target.value)}
                />
              </div>

              <Button type="submit" disabled={isFetchingAnalysis}>
                Aplicar análise
              </Button>
            </div>
          </form>

          {(filterError || optionsError || analysisError) && (
            <Alert variant="destructive">
              <AlertTriangle className="h-4 w-4" aria-hidden="true" />
              <AlertTitle>Não foi possível processar a seleção</AlertTitle>
              <AlertDescription>{filterError ?? optionsError ?? analysisError}</AlertDescription>
            </Alert>
          )}
        </CardContent>
      </Card>

      {/* Estado de carregamento inicial */}
      {isLoadingAnalysis && !analysis && (
        <Card>
          <CardContent className="py-12 text-center text-sm text-muted-foreground">
            Calculando séries temporais e medidas descritivas...
          </CardContent>
        </Card>
      )}

      {/* Resultados */}
      {analysis && (
        <div className="space-y-6">
          {/* Resumo operacional e cobertura */}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Vendas válidas no recorte</CardDescription>
                <CardTitle className="font-mono text-2xl tabular-nums">
                  {analysis.resumoVendas.vendasValidasRecorte}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground space-y-0.5">
                <p className="font-mono tabular-nums">
                  Manuais: {analysis.resumoVendas.vendasManuaisRecorte} · Importadas:{' '}
                  {analysis.resumoVendas.vendasImportadasRecorte}
                </p>
                {analysis.resumoVendas.vendasCanceladasPeriodo > 0 && (
                  <p>{analysis.resumoVendas.vendasCanceladasPeriodo} cancelada(s) excluída(s)</p>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Cobertura operacional</CardDescription>
                <CardTitle className="font-mono text-2xl tabular-nums">
                  {analysis.cobertura.diasFuncionamentoCobertos}/
                  {analysis.cobertura.diasFuncionamento}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground space-y-0.5">
                <p className="font-mono tabular-nums">
                  Sem funcionamento: {analysis.cobertura.diasSemFuncionamento} · Sem cobertura:{' '}
                  {analysis.cobertura.diasSemCobertura}
                </p>
                <p>
                  {analysis.cobertura.coberturaManualDesde
                    ? `Manual desde ${formatarDataBR(analysis.cobertura.coberturaManualDesde)}`
                    : 'Cobertura manual ainda não declarada'}
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Unidades no recorte</CardDescription>
                <CardTitle className="font-mono text-2xl tabular-nums">
                  {analysis.unidadesPresentes.length > 0
                    ? analysis.unidadesPresentes.join(' · ')
                    : '—'}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">
                {analysis.possuiUnidadesIncompativeis
                  ? 'Unidades incompatíveis separadas em blocos independentes.'
                  : 'Unidade compatível para leitura direta.'}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Ciclos anuais completos</CardDescription>
                <CardTitle className="font-mono text-2xl tabular-nums">
                  {analysis.cobertura.ciclosAnuaisCompletos}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">
                Lotes completos: {analysis.cobertura.lotesCompletosNoPeriodo} · Parciais:{' '}
                {analysis.cobertura.lotesIncompletosNoPeriodo}
              </CardContent>
            </Card>
          </div>

          {/* Avisos metodológicos */}
          {analysis.avisos.length > 0 && (
            <Alert>
              <Info className="h-4 w-4" aria-hidden="true" />
              <AlertTitle>Avisos de cobertura e leitura estatística</AlertTitle>
              <AlertDescription className="space-y-2">
                <ul className="list-disc pl-5 space-y-1">
                  {analysis.avisos.map((aviso, index) => (
                    <li key={index}>{aviso}</li>
                  ))}
                </ul>
                <div className="flex flex-wrap gap-3 pt-1 text-xs">
                  <Link to="/configuracoes" className="font-medium text-primary underline">
                    Revisar funcionamento e cobertura manual
                  </Link>
                  <Link to="/importacao-exportacao" className="font-medium text-primary underline">
                    Gerenciar lotes históricos importados
                  </Link>
                  <button
                    type="button"
                    onClick={() => setActiveExplanationCode('COBERTURA_ZEROS')}
                    className="font-medium text-primary underline cursor-pointer"
                  >
                    Entender zeros confirmados e lacunas
                  </button>
                </div>
              </AlertDescription>
            </Alert>
          )}

          {/* Sem grupos retornados */}
          {analysis.grupos.length === 0 ? (
            <Card>
              <CardContent className="py-12 text-center space-y-4">
                <BarChart3 className="mx-auto h-8 w-8 text-muted-foreground" aria-hidden="true" />
                <div className="space-y-1">
                  <h2 className="text-base font-semibold text-foreground">
                    Nenhuma venda válida encontrada para este recorte
                  </h2>
                  <p className="mx-auto max-w-xl text-sm text-muted-foreground">
                    Ajuste o período, a categoria ou os produtos selecionados, ou registre/importe
                    vendas concluídas para iniciar a análise estatística.
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <Button asChild size="sm">
                    <Link to="/vendas">Registrar venda</Link>
                  </Button>
                  <Button asChild variant="outline" size="sm">
                    <Link to="/importacao-exportacao">Importar histórico</Link>
                  </Button>
                </div>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-8">
              {analysis.grupos.map((grupo) => (
                <GrupoAnaliseSection
                  key={`${grupo.id}-${appliedFilter.variavel}-${appliedFilter.agrupamento}-${appliedFilter.dataInicio}-${appliedFilter.dataFim}`}
                  grupo={grupo}
                  variavel={appliedFilter.variavel}
                  agrupamento={appliedFilter.agrupamento}
                  ciclosAnuaisCompletos={analysis.cobertura.ciclosAnuaisCompletos}
                  onOpenExplanation={(codigo) => setActiveExplanationCode(codigo)}
                />
              ))}
            </div>
          )}
        </div>
      )}

      <StatExplanationDialog
        activeDefinition={activeDefinition}
        allDefinitions={allDefinitions}
        isOpen={Boolean(activeExplanationCode)}
        onSelectCode={(codigo) => setActiveExplanationCode(codigo)}
        onClose={() => setActiveExplanationCode(null)}
      />
    </div>
  );
}
