import ReactECharts from 'echarts-for-react';
import {
  AGRUPAMENTO_TEMPORAL_META,
  formatarIntervaloBucketAnalise,
  formatarValorVariavelAnalise,
  type AgrupamentoTemporal,
  type HistogramaResultado,
  type PadraoDiaSemanaItem,
  type PadraoMensalItem,
  type SerieAnalitica,
  type StatusPontoSerieAnalitica,
  type VariavelAnalise,
} from '@/modules/analytics/model/analytics.types';
import type { UnidadeMedida } from '@/modules/products/model/product.types';

const ECHARTS_RENDER_OPTS = { renderer: 'svg' as const };

const SERIES_PALETTE = ['#1d4ed8', '#0f766e', '#b45309', '#4338ca', '#be123c', '#0369a1'] as const;

export function descreverStatusPontoAnalise(
  status: StatusPontoSerieAnalitica,
  incluidoNasMedidas: boolean,
): string {
  switch (status) {
    case 'COBERTO':
      return 'Cobertura confirmada';
    case 'COBERTO_ZERO':
      return 'Sem vendas em período operacional coberto (zero confirmado)';
    case 'INCOMPLETO_COM_DADOS':
      return incluidoNasMedidas
        ? 'Cobertura parcial (somente registros confirmados, sem zerar lacunas)'
        : 'Período incompleto (excluído das medidas descritivas para evitar viés)';
    case 'NAO_OPERACIONAL':
      return 'Sem funcionamento habitual — não contabilizado como zero';
    case 'SEM_COBERTURA':
      return 'Sem cobertura confirmada — dado ausente (não é zero)';
    case 'FUTURO':
      return 'Data futura — sem apuração';
    case 'SEM_VENDA_PRECO':
      return 'Sem venda no período — preço ausente (nunca zero)';
  }
}

export interface SerieTemporalAnaliseChartProps {
  series: ReadonlyArray<SerieAnalitica>;
  variavel: VariavelAnalise;
  unidadeProduto: UnidadeMedida | null;
  agrupamento: AgrupamentoTemporal;
}

export function SerieTemporalAnaliseChart({
  series,
  variavel,
  unidadeProduto,
  agrupamento,
}: SerieTemporalAnaliseChartProps) {
  const referencia = series[0];
  if (!referencia) return null;

  const labels = referencia.pontos.map((p) => p.rotulo);
  const seriesLimitadas = series.slice(0, 6);

  const echartsSeries = seriesLimitadas.map((serie, idx) => {
    const color = SERIES_PALETTE[idx % SERIES_PALETTE.length];
    const isAggregated = serie.tipoSerie === 'AGREGADO_COMPATIVEL';
    return {
      name: serie.nome,
      type: seriesLimitadas.length === 1 && variavel !== 'PRECO_EFETIVO' ? 'bar' : 'line',
      data: serie.pontos.map((p) => ({
        value: p.valor,
        itemStyle:
          p.status === 'INCOMPLETO_COM_DADOS'
            ? { color: '#d97706', borderType: 'dashed' }
            : { color },
      })),
      connectNulls: false,
      smooth: false,
      symbolSize: isAggregated ? 7 : 6,
      barMaxWidth: 28,
      lineStyle: {
        color,
        width: isAggregated ? 2.5 : 2,
        type: isAggregated ? 'solid' : 'solid',
      },
      itemStyle: { color },
    };
  });

  const option = {
    animationDuration: 220,
    grid: {
      top: seriesLimitadas.length > 1 ? 48 : 30,
      right: 24,
      bottom: 36,
      left: 72,
      containLabel: false,
    },
    legend:
      seriesLimitadas.length > 1
        ? {
            top: 4,
            left: 0,
            textStyle: { color: '#475569', fontSize: 11 },
            data: seriesLimitadas.map((s) => s.nome),
          }
        : undefined,
    tooltip: {
      trigger: 'axis',
      backgroundColor: '#ffffff',
      borderColor: '#e2e8f0',
      borderWidth: 1,
      textStyle: { color: '#0f172a', fontSize: 12 },
      formatter: (params: Array<{ dataIndex?: number }>) => {
        const idx = params?.[0]?.dataIndex ?? 0;
        const pRef = referencia.pontos[idx];
        if (!pRef) return '';
        const intervaloTexto = formatarIntervaloBucketAnalise(pRef.periodoInicio, pRef.periodoFim);
        const linhas = seriesLimitadas.map((serie) => {
          const pt = serie.pontos[idx];
          if (!pt) return '';
          const valFmt =
            pt.valor === null
              ? 'Ausente'
              : formatarValorVariavelAnalise(pt.valor, variavel, unidadeProduto);
          const statusTxt = descreverStatusPontoAnalise(pt.status, pt.incluidoNasMedidas);
          return `<div><span style="font-weight:600;">${serie.nome}:</span> ${valFmt}<br/><span style="color:#475569;font-size:11px;">${statusTxt}</span></div>`;
        });
        return [
          `<div style="font-weight:600;margin-bottom:6px;">${intervaloTexto}</div>`,
          ...linhas,
        ].join('');
      },
    },
    xAxis: {
      type: 'category',
      data: labels,
      axisLine: { lineStyle: { color: '#cbd5e1' } },
      axisLabel: { color: '#475569', fontSize: 11 },
    },
    yAxis: {
      type: 'value',
      name:
        variavel === 'FATURAMENTO'
          ? 'R$'
          : variavel === 'PRECO_EFETIVO'
            ? `R$/${unidadeProduto ?? 'un'}`
            : (unidadeProduto ?? 'Qtd'),
      nameTextStyle: { color: '#475569', fontSize: 11 },
      axisLabel: {
        color: '#475569',
        fontSize: 11,
        formatter: (val: number) =>
          variavel === 'QUANTIDADE'
            ? new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 }).format(val)
            : `R$ ${new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 }).format(val)}`,
      },
      splitLine: { lineStyle: { color: '#f1f5f9' } },
    },
    series: echartsSeries,
  };

  return (
    <div
      className="w-full"
      role="img"
      aria-label={`Série temporal (${AGRUPAMENTO_TEMPORAL_META[agrupamento].rotulo})`}
    >
      <ReactECharts
        option={option}
        opts={ECHARTS_RENDER_OPTS}
        style={{ height: '300px', width: '100%' }}
        notMerge
      />
    </div>
  );
}

export interface HistogramaAnaliseChartProps {
  histograma: HistogramaResultado;
  variavel: VariavelAnalise;
  unidadeProduto: UnidadeMedida | null;
}

export function HistogramaAnaliseChart({
  histograma,
  variavel,
  unidadeProduto,
}: HistogramaAnaliseChartProps) {
  const labels = histograma.bins.map((b) => b.rotulo);
  const freqs = histograma.bins.map((b) => b.frequencia);

  const option = {
    animationDuration: 220,
    grid: {
      top: 24,
      right: 20,
      bottom: 48,
      left: 52,
      containLabel: false,
    },
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      backgroundColor: '#ffffff',
      borderColor: '#e2e8f0',
      borderWidth: 1,
      textStyle: { color: '#0f172a', fontSize: 12 },
      formatter: (params: Array<{ dataIndex?: number }>) => {
        const idx = params?.[0]?.dataIndex ?? 0;
        const bin = histograma.bins[idx];
        if (!bin) return '';
        return [
          `<div style="font-weight:600;margin-bottom:4px;">Faixa ${bin.rotulo}</div>`,
          `<div>Frequência: <strong>${bin.frequencia}</strong> observação(ões)</div>`,
          `<div>Participação: <strong>${bin.percentual.toFixed(1).replace('.', ',')}%</strong> (de n = ${histograma.n})</div>`,
          `<div style="color:#475569;font-size:11px;margin-top:4px;">De ${formatarValorVariavelAnalise(bin.inicio, variavel, unidadeProduto)} até ${formatarValorVariavelAnalise(bin.fim, variavel, unidadeProduto)}</div>`,
        ].join('');
      },
    },
    xAxis: {
      type: 'category',
      data: labels,
      axisLine: { lineStyle: { color: '#cbd5e1' } },
      axisLabel: {
        color: '#475569',
        fontSize: 10,
        interval: 0,
        rotate: histograma.bins.length > 5 ? 18 : 0,
      },
    },
    yAxis: {
      type: 'value',
      name: 'Freq.',
      minInterval: 1,
      nameTextStyle: { color: '#475569', fontSize: 11 },
      axisLabel: { color: '#475569', fontSize: 11 },
      splitLine: { lineStyle: { color: '#f1f5f9' } },
    },
    series: [
      {
        name: 'Frequência',
        type: 'bar',
        data: freqs,
        barCategoryGap: '8%',
        itemStyle: { color: '#0f766e', borderRadius: [3, 3, 0, 0] },
      },
    ],
  };

  return (
    <div className="w-full" role="img" aria-label="Histograma de frequências">
      <ReactECharts
        option={option}
        opts={ECHARTS_RENDER_OPTS}
        style={{ height: '270px', width: '100%' }}
        notMerge
      />
    </div>
  );
}

export interface BoxPlotAnaliseChartProps {
  series: ReadonlyArray<SerieAnalitica>;
  variavel: VariavelAnalise;
  unidadeProduto: UnidadeMedida | null;
}

export function BoxPlotAnaliseChart({
  series,
  variavel,
  unidadeProduto,
}: BoxPlotAnaliseChartProps) {
  const validSeries = series.filter((s) => s.boxPlot.adequado).slice(0, 8);
  if (validSeries.length === 0) return null;

  const categories = validSeries.map((s) =>
    s.nome.length > 22 ? `${s.nome.slice(0, 20)}…` : s.nome,
  );
  // ECharts boxplot: [min, Q1, median, Q3, max]
  const boxData = validSeries.map((s) => [
    s.boxPlot.minimo ?? 0,
    s.boxPlot.q1 ?? 0,
    s.boxPlot.mediana ?? 0,
    s.boxPlot.q3 ?? 0,
    s.boxPlot.maximo ?? 0,
  ]);

  const scatterOutliers: Array<[number, number]> = [];
  validSeries.forEach((s, idx) => {
    for (const v of [...s.boxPlot.outliersInferiores, ...s.boxPlot.outliersSuperiores]) {
      scatterOutliers.push([idx, v]);
    }
  });

  const option = {
    animationDuration: 220,
    grid: {
      top: 28,
      right: 24,
      bottom: 40,
      left: 72,
      containLabel: false,
    },
    legend:
      scatterOutliers.length > 0
        ? {
            top: 2,
            right: 8,
            textStyle: { color: '#475569', fontSize: 11 },
            data: ['Quartis R-7 e extremos reais', 'Atípico sinalizado (não removido)'],
          }
        : undefined,
    tooltip: {
      trigger: 'item',
      backgroundColor: '#ffffff',
      borderColor: '#e2e8f0',
      borderWidth: 1,
      textStyle: { color: '#0f172a', fontSize: 12 },
      formatter: (param: { seriesType?: string; dataIndex?: number; value?: number[] }) => {
        if (param.seriesType === 'scatter' && Array.isArray(param.value)) {
          const s = validSeries[param.value[0]];
          return [
            `<div style="font-weight:600;margin-bottom:4px;">${s?.nome ?? ''}</div>`,
            `<div>Valor atípico sinalizado: <strong>${formatarValorVariavelAnalise(param.value[1], variavel, unidadeProduto)}</strong></div>`,
            `<div style="color:#475569;font-size:11px;">Mantido nos extremos e medidas descritivas.</div>`,
          ].join('');
        }
        const idx = param.dataIndex ?? 0;
        const s = validSeries[idx];
        if (!s) return '';
        const bp = s.boxPlot;
        const fmt = (v: number | null) => formatarValorVariavelAnalise(v, variavel, unidadeProduto);
        return [
          `<div style="font-weight:600;margin-bottom:4px;">${s.nome} (n = ${bp.n})</div>`,
          `<div>Máximo: <strong>${fmt(bp.maximo)}</strong></div>`,
          `<div>Q3 (75%, R-7): <strong>${fmt(bp.q3)}</strong></div>`,
          `<div>Mediana (Q2): <strong>${fmt(bp.mediana)}</strong></div>`,
          `<div>Q1 (25%, R-7): <strong>${fmt(bp.q1)}</strong></div>`,
          `<div>Mínimo: <strong>${fmt(bp.minimo)}</strong></div>`,
          `<div>IIQ (Q3 − Q1): <strong>${fmt(bp.iiq)}</strong></div>`,
        ].join('');
      },
    },
    xAxis: {
      type: 'category',
      data: categories,
      axisLine: { lineStyle: { color: '#cbd5e1' } },
      axisLabel: { color: '#0f172a', fontSize: 11 },
    },
    yAxis: {
      type: 'value',
      axisLabel: {
        color: '#475569',
        fontSize: 11,
        formatter: (val: number) =>
          variavel === 'QUANTIDADE'
            ? new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 }).format(val)
            : `R$ ${new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 }).format(val)}`,
      },
      splitLine: { lineStyle: { color: '#f1f5f9' } },
    },
    series: [
      {
        name: 'Quartis R-7 e extremos reais',
        type: 'boxplot',
        data: boxData,
        itemStyle: {
          color: '#dbeafe',
          borderColor: '#1d4ed8',
          borderWidth: 1.5,
        },
      },
      ...(scatterOutliers.length > 0
        ? [
            {
              name: 'Atípico sinalizado (não removido)',
              type: 'scatter',
              data: scatterOutliers,
              symbolSize: 7,
              itemStyle: { color: '#b45309' },
            },
          ]
        : []),
    ],
  };

  return (
    <div className="w-full" role="img" aria-label="Diagrama de caixa (Box Plot)">
      <ReactECharts
        option={option}
        opts={ECHARTS_RENDER_OPTS}
        style={{ height: '270px', width: '100%' }}
        notMerge
      />
    </div>
  );
}

export interface PadraoDiaSemanaChartProps {
  itens: ReadonlyArray<PadraoDiaSemanaItem>;
  variavel: VariavelAnalise;
  unidadeProduto: UnidadeMedida | null;
}

export function PadraoDiaSemanaChart({
  itens,
  variavel,
  unidadeProduto,
}: PadraoDiaSemanaChartProps) {
  const labels = itens.map((i) => i.nomeCurto);
  const values = itens.map((i) => (i.situacao === 'NAO_OPERACIONAL' ? null : i.media));

  const option = {
    animationDuration: 220,
    grid: { top: 20, right: 16, bottom: 32, left: 68, containLabel: false },
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      backgroundColor: '#ffffff',
      borderColor: '#e2e8f0',
      borderWidth: 1,
      textStyle: { color: '#0f172a', fontSize: 12 },
      formatter: (params: Array<{ dataIndex?: number }>) => {
        const idx = params?.[0]?.dataIndex ?? 0;
        const item = itens[idx];
        if (!item) return '';
        const mediaTxt = formatarValorVariavelAnalise(item.media, variavel, unidadeProduto);
        const medianaTxt = formatarValorVariavelAnalise(item.mediana, variavel, unidadeProduto);
        return [
          `<div style="font-weight:600;margin-bottom:4px;">${item.nomeCompleto}</div>`,
          `<div>Média observada: <strong>${mediaTxt}</strong></div>`,
          `<div>Mediana observada: <strong>${medianaTxt}</strong></div>`,
          `<div>Observações válidas (n): <strong>${item.nObservacoes}</strong></div>`,
          `<div>Operacionais cobertos: <strong>${item.ocorrenciasCobertas}/${item.ocorrenciasOperacionais}</strong></div>`,
        ].join('');
      },
    },
    xAxis: {
      type: 'category',
      data: labels,
      axisLine: { lineStyle: { color: '#cbd5e1' } },
      axisLabel: { color: '#0f172a', fontSize: 11 },
    },
    yAxis: {
      type: 'value',
      axisLabel: {
        color: '#475569',
        fontSize: 11,
        formatter: (val: number) =>
          variavel === 'QUANTIDADE'
            ? new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 }).format(val)
            : `R$ ${new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 }).format(val)}`,
      },
      splitLine: { lineStyle: { color: '#f1f5f9' } },
    },
    series: [
      {
        name: 'Média por dia da semana',
        type: 'bar',
        data: values,
        barMaxWidth: 28,
        itemStyle: { color: '#1d4ed8', borderRadius: [3, 3, 0, 0] },
      },
    ],
  };

  return (
    <div className="w-full" role="img" aria-label="Padrão descritivo por dia da semana">
      <ReactECharts
        option={option}
        opts={ECHARTS_RENDER_OPTS}
        style={{ height: '240px', width: '100%' }}
        notMerge
      />
    </div>
  );
}

export interface PadraoMensalChartProps {
  itens: ReadonlyArray<PadraoMensalItem>;
  variavel: VariavelAnalise;
  unidadeProduto: UnidadeMedida | null;
}

export function PadraoMensalChart({ itens, variavel, unidadeProduto }: PadraoMensalChartProps) {
  const labels = itens.map((i) => i.rotulo);
  const values = itens.map((i) => ({
    value: i.valor,
    itemStyle: {
      color: i.incluidoComoCompleto ? '#0f766e' : '#d97706',
      borderRadius: [3, 3, 0, 0],
    },
  }));

  const option = {
    animationDuration: 220,
    grid: { top: 20, right: 16, bottom: 36, left: 68, containLabel: false },
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      backgroundColor: '#ffffff',
      borderColor: '#e2e8f0',
      borderWidth: 1,
      textStyle: { color: '#0f172a', fontSize: 12 },
      formatter: (params: Array<{ dataIndex?: number }>) => {
        const idx = params?.[0]?.dataIndex ?? 0;
        const item = itens[idx];
        if (!item) return '';
        const valorTxt = formatarValorVariavelAnalise(item.valor, variavel, unidadeProduto);
        return [
          `<div style="font-weight:600;margin-bottom:4px;">${item.rotulo}</div>`,
          `<div>Valor no mês: <strong>${valorTxt}</strong></div>`,
          `<div>Dias operacionais cobertos: <strong>${item.diasFuncionamentoCobertos}/${item.diasFuncionamento}</strong></div>`,
          `<div style="color:#475569;font-size:11px;margin-top:4px;">${descreverStatusPontoAnalise(item.status, item.incluidoComoCompleto)}</div>`,
        ].join('');
      },
    },
    xAxis: {
      type: 'category',
      data: labels,
      axisLine: { lineStyle: { color: '#cbd5e1' } },
      axisLabel: { color: '#0f172a', fontSize: 11 },
    },
    yAxis: {
      type: 'value',
      axisLabel: {
        color: '#475569',
        fontSize: 11,
        formatter: (val: number) =>
          variavel === 'QUANTIDADE'
            ? new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 }).format(val)
            : `R$ ${new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 }).format(val)}`,
      },
      splitLine: { lineStyle: { color: '#f1f5f9' } },
    },
    series: [
      {
        name: 'Desempenho mensal observado',
        type: 'bar',
        data: values,
        barMaxWidth: 28,
      },
    ],
  };

  return (
    <div className="w-full" role="img" aria-label="Padrão descritivo por mês-calendário">
      <ReactECharts
        option={option}
        opts={ECHARTS_RENDER_OPTS}
        style={{ height: '240px', width: '100%' }}
        notMerge
      />
    </div>
  );
}
