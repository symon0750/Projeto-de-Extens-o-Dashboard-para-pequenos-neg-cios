import ReactECharts from 'echarts-for-react';
import {
  descreverPeriodoBucketTemporal,
  formatarRotuloBucketTemporal,
  GRANULARIDADE_META,
  type CriterioRankingProdutos,
  type DesempenhoCategoriaDashboard,
  type GranularidadeTemporal,
  type PontoSerieTemporalDashboard,
  type ProdutoRankingDashboard,
  type StatusCoberturaBucket,
} from '@/modules/dashboard/model/dashboard.types';
import type { UnidadeMedida } from '@/modules/products/model/product.types';
import { formatarMoedaBRL, formatarQuantidade } from '@/shared/utils/format';

const ECHARTS_RENDER_OPTS = { renderer: 'svg' as const };

function descreverStatusCoberturaBucket(status: StatusCoberturaBucket): string {
  switch (status) {
    case 'COBERTO':
      return 'Cobertura confirmada';
    case 'PARCIAL_COM_DADOS':
      return 'Dados registrados (cobertura parcial no intervalo)';
    case 'COBERTO_ZERO':
      return 'Dia/período de funcionamento sem vendas (zero confirmado)';
    case 'NAO_OPERACIONAL':
      return 'Sem funcionamento habitual — não contabilizado como zero';
    case 'FUTURO':
      return 'Data futura — sem apuração';
    case 'SEM_COBERTURA':
      return 'Sem cobertura confirmada — ausência não preenchida como zero';
  }
}

export interface EvolucaoTemporalChartProps {
  serie: ReadonlyArray<PontoSerieTemporalDashboard>;
  granularidade: GranularidadeTemporal;
}

export function EvolucaoTemporalChart({ serie, granularidade }: EvolucaoTemporalChartProps) {
  const labels = serie.map((p) => formatarRotuloBucketTemporal(p, granularidade));
  const faturamentoData = serie.map((p) => p.faturamento);
  const vendasData = serie.map((p) => p.quantidadeVendas);

  const option = {
    animationDuration: 250,
    grid: {
      top: 44,
      right: 52,
      bottom: 34,
      left: 68,
      containLabel: false,
    },
    legend: {
      top: 4,
      left: 0,
      textStyle: { color: '#475569', fontSize: 12 },
      data: ['Faturamento (R$)', 'Vendas válidas'],
    },
    tooltip: {
      trigger: 'axis',
      backgroundColor: '#ffffff',
      borderColor: '#e2e8f0',
      borderWidth: 1,
      textStyle: { color: '#0f172a', fontSize: 12 },
      formatter: (params: Array<{ dataIndex?: number }>) => {
        const idx = params?.[0]?.dataIndex ?? 0;
        const ponto = serie[idx];
        if (!ponto) return '';
        const periodoTexto = descreverPeriodoBucketTemporal(ponto);
        const faturamentoTexto =
          ponto.faturamento === null
            ? 'Sem cobertura / fechado'
            : formatarMoedaBRL(ponto.faturamento);
        const vendasTexto =
          ponto.quantidadeVendas === null ? '—' : `${ponto.quantidadeVendas} venda(s)`;
        const statusTexto = descreverStatusCoberturaBucket(ponto.coberturaStatus);
        return [
          `<div style="font-weight:600;margin-bottom:4px;">${periodoTexto}</div>`,
          `<div>Faturamento: <strong>${faturamentoTexto}</strong></div>`,
          `<div>Vendas válidas: <strong>${vendasTexto}</strong></div>`,
          `<div style="color:#475569;margin-top:4px;font-size:11px;">${statusTexto}</div>`,
        ].join('');
      },
    },
    xAxis: {
      type: 'category',
      data: labels,
      axisLine: { lineStyle: { color: '#cbd5e1' } },
      axisLabel: { color: '#475569', fontSize: 11 },
    },
    yAxis: [
      {
        type: 'value',
        name: 'R$',
        nameTextStyle: { color: '#475569', fontSize: 11 },
        axisLabel: {
          color: '#475569',
          fontSize: 11,
          formatter: (val: number) =>
            new Intl.NumberFormat('pt-BR', {
              notation: val >= 10000 ? 'compact' : 'standard',
              maximumFractionDigits: 0,
            }).format(val),
        },
        splitLine: { lineStyle: { color: '#f1f5f9' } },
      },
      {
        type: 'value',
        name: 'Vendas',
        minInterval: 1,
        nameTextStyle: { color: '#475569', fontSize: 11 },
        axisLabel: { color: '#475569', fontSize: 11 },
        splitLine: { show: false },
      },
    ],
    series: [
      {
        name: 'Faturamento (R$)',
        type: 'bar',
        yAxisIndex: 0,
        data: faturamentoData,
        barMaxWidth: 28,
        itemStyle: { color: '#1d4ed8', borderRadius: [3, 3, 0, 0] },
      },
      {
        name: 'Vendas válidas',
        type: 'line',
        yAxisIndex: 1,
        data: vendasData,
        connectNulls: false,
        smooth: false,
        symbolSize: 6,
        lineStyle: { color: '#0f766e', width: 2 },
        itemStyle: { color: '#0f766e' },
      },
    ],
  };

  return (
    <div
      className="w-full"
      role="img"
      aria-label={`Gráfico de evolução de faturamento e vendas válidas com agrupamento ${GRANULARIDADE_META[granularidade].rotulo}`}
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

export interface RankingProdutosChartProps {
  produtos: ReadonlyArray<ProdutoRankingDashboard>;
  criterio: CriterioRankingProdutos;
  unidadeQuantidade?: UnidadeMedida;
}

export function RankingProdutosChart({
  produtos,
  criterio,
  unidadeQuantidade,
}: RankingProdutosChartProps) {
  const top = produtos.slice(0, 8).slice().reverse();
  const labels = top.map((p) => (p.nome.length > 26 ? `${p.nome.slice(0, 24)}…` : p.nome));
  const values = top.map((p) => {
    if (criterio === 'QUANTIDADE') return p.quantidadeVendida;
    if (criterio === 'FREQUENCIA') return p.frequenciaVendas;
    return p.faturamento;
  });

  const option = {
    animationDuration: 250,
    grid: {
      top: 12,
      right: 28,
      bottom: 28,
      left: 140,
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
        const p = top[idx];
        if (!p) return '';
        return [
          `<div style="font-weight:600;margin-bottom:4px;">${p.nome} (${p.codigoReferencia})</div>`,
          `<div>Quantidade: <strong>${formatarQuantidade(p.quantidadeVendida, p.unidadeMedida)}</strong></div>`,
          `<div>Faturamento: <strong>${formatarMoedaBRL(p.faturamento)}</strong></div>`,
          `<div>Transações: <strong>${p.frequenciaVendas}</strong></div>`,
        ].join('');
      },
    },
    xAxis: {
      type: 'value',
      minInterval: criterio === 'FREQUENCIA' ? 1 : 0,
      axisLabel: {
        color: '#475569',
        fontSize: 11,
        formatter: (val: number) => {
          if (criterio === 'QUANTIDADE' && unidadeQuantidade) {
            return `${val} ${unidadeQuantidade}`;
          }
          if (criterio === 'FATURAMENTO') {
            return `R$ ${val}`;
          }
          return `${val}`;
        },
      },
      splitLine: { lineStyle: { color: '#f1f5f9' } },
    },
    yAxis: {
      type: 'category',
      data: labels,
      axisLine: { lineStyle: { color: '#cbd5e1' } },
      axisLabel: { color: '#0f172a', fontSize: 11 },
    },
    series: [
      {
        type: 'bar',
        data: values,
        barMaxWidth: 20,
        itemStyle: {
          color: criterio === 'QUANTIDADE' ? '#0f766e' : '#1d4ed8',
          borderRadius: [0, 3, 3, 0],
        },
      },
    ],
  };

  return (
    <div className="w-full" role="img" aria-label="Gráfico de ranking de produtos mais vendidos">
      <ReactECharts
        option={option}
        opts={ECHARTS_RENDER_OPTS}
        style={{ height: '260px', width: '100%' }}
        notMerge
      />
    </div>
  );
}

export interface DesempenhoCategoriasChartProps {
  categorias: ReadonlyArray<DesempenhoCategoriaDashboard>;
}

export function DesempenhoCategoriasChart({ categorias }: DesempenhoCategoriasChartProps) {
  const top = categorias.slice(0, 8).slice().reverse();
  const labels = top.map((c) =>
    c.categoriaNome.length > 22 ? `${c.categoriaNome.slice(0, 20)}…` : c.categoriaNome,
  );
  const values = top.map((c) => c.faturamento);

  const option = {
    animationDuration: 250,
    grid: {
      top: 12,
      right: 28,
      bottom: 28,
      left: 132,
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
        const c = top[idx];
        if (!c) return '';
        const unidadesTxt = c.quantidadesPorUnidade
          .map((q) => formatarQuantidade(q.quantidadeVendida, q.unidadeMedida))
          .join(' · ');
        return [
          `<div style="font-weight:600;margin-bottom:4px;">${c.categoriaNome}</div>`,
          `<div>Faturamento: <strong>${formatarMoedaBRL(c.faturamento)}</strong></div>`,
          `<div>Vendas com a categoria: <strong>${c.frequenciaVendas}</strong></div>`,
          unidadesTxt ? `<div>Volumes por unidade: <strong>${unidadesTxt}</strong></div>` : '',
        ].join('');
      },
    },
    xAxis: {
      type: 'value',
      axisLabel: {
        color: '#475569',
        fontSize: 11,
        formatter: (val: number) => `R$ ${val}`,
      },
      splitLine: { lineStyle: { color: '#f1f5f9' } },
    },
    yAxis: {
      type: 'category',
      data: labels,
      axisLine: { lineStyle: { color: '#cbd5e1' } },
      axisLabel: { color: '#0f172a', fontSize: 11 },
    },
    series: [
      {
        type: 'bar',
        data: values,
        barMaxWidth: 20,
        itemStyle: {
          color: '#334155',
          borderRadius: [0, 3, 3, 0],
        },
      },
    ],
  };

  return (
    <div className="w-full" role="img" aria-label="Gráfico de desempenho por categoria">
      <ReactECharts
        option={option}
        opts={ECHARTS_RENDER_OPTS}
        style={{ height: '260px', width: '100%' }}
        notMerge
      />
    </div>
  );
}
