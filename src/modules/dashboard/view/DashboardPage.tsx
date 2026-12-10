import {
  AlertTriangle,
  ArrowRight,
  BarChart2,
  CalendarRange,
  HelpCircle,
  Info,
  PackageCheck,
  PackageX,
  RefreshCw,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { useEstablishmentController } from '@/modules/establishment/controller/useEstablishmentController';
import { useDashboardController } from '@/modules/dashboard/controller/useDashboardController';
import {
  GRANULARIDADE_META,
  ordenarRankingProdutos,
  PRESET_PERIODO_META,
  PRESETS_PERIODO_DASHBOARD,
  type CodigoKPI,
  type CriterioRankingProdutos,
  type PreferenciaGranularidade,
} from '@/modules/dashboard/model/dashboard.types';
import {
  DesempenhoCategoriasChart,
  EvolucaoTemporalChart,
  RankingProdutosChart,
} from '@/modules/dashboard/view/DashboardCharts';
import { KpiExplanationDialog } from '@/modules/dashboard/view/KpiExplanationDialog';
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
import { formatarMoedaBRL, formatarQuantidade } from '@/shared/utils/format';

export function DashboardPage() {
  const { establishment } = useEstablishmentController();
  const {
    preset,
    appliedFilter,
    effectiveGranularity,
    draftInicio,
    draftFim,
    filterError,
    selectPreset,
    updateDraftDates,
    applyCustomPeriod,
    setGranularityPreference,
    getKpiDefinition,
    salesData,
    isLoadingSales,
    isFetchingSales,
    salesError,
    refetchSales,
    stockData,
    isLoadingStock,
    isFetchingStock,
    stockError,
    refetchStock,
    refreshAll,
  } = useDashboardController();

  const [activeKpiCode, setActiveKpiCode] = useState<CodigoKPI | null>(null);
  const [rankingCriterio, setRankingCriterio] = useState<CriterioRankingProdutos>('FATURAMENTO');
  const [selectedRankingUnit, setSelectedRankingUnit] = useState<UnidadeMedida | null>(null);

  const availableUnits = useMemo<UnidadeMedida[]>(() => {
    if (!salesData) return [];
    return salesData.quantidadesPorUnidade.map((u) => u.unidadeMedida);
  }, [salesData]);

  const effectiveRankingUnit = useMemo<UnidadeMedida | null>(() => {
    if (availableUnits.length === 0) return null;
    if (selectedRankingUnit && availableUnits.includes(selectedRankingUnit)) {
      return selectedRankingUnit;
    }
    return availableUnits[0];
  }, [availableUnits, selectedRankingUnit]);

  const orderedRanking = useMemo(() => {
    if (!salesData) return [];
    return ordenarRankingProdutos(
      salesData.rankingProdutos,
      rankingCriterio,
      rankingCriterio === 'QUANTIDADE' ? effectiveRankingUnit : null,
    );
  }, [salesData, rankingCriterio, effectiveRankingUnit]);

  const activeKpiDefinition = activeKpiCode ? getKpiDefinition(activeKpiCode) : null;

  const hasValidSalesInPeriod = (salesData?.resumo.quantidadeVendas ?? 0) > 0;
  const hasTemporalPoints = (salesData?.serieTemporal.length ?? 0) > 0;
  const hasAnyPlottableTemporalPoint = Boolean(
    salesData?.serieTemporal.some((p) => p.faturamento !== null || p.quantidadeVendas !== null),
  );

  const granularityLabel =
    appliedFilter.granularidadePreferida === 'AUTO'
      ? `${GRANULARIDADE_META[effectiveGranularity].rotulo} (automático)`
      : `${GRANULARIDADE_META[effectiveGranularity].rotulo} (selecionado)`;

  return (
    <div className="space-y-8">
      {/* Cabeçalho */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">
            Dashboard geral
          </h1>
          <p className="text-sm text-muted-foreground">
            {establishment?.nome ?? 'Estabelecimento'} · Moeda{' '}
            <span className="font-mono">{establishment?.moeda ?? 'BRL'}</span> · Fuso{' '}
            <span className="font-mono">{establishment?.fusoHorario ?? 'America/Fortaleza'}</span> ·
            Indicadores somente leitura
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void refreshAll()}
            disabled={isFetchingSales || isFetchingStock}
          >
            <RefreshCw
              className={cn('h-4 w-4', (isFetchingSales || isFetchingStock) && 'animate-spin')}
              aria-hidden="true"
            />
            <span>Atualizar indicadores</span>
          </Button>
          <Button asChild size="sm">
            <Link to="/vendas">
              <span>Ir para vendas</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </Button>
        </div>
      </div>

      {/* Barra de filtro temporal (aplica-se apenas a vendas) */}
      <Card>
        <CardHeader className="pb-4">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2">
              <CalendarRange className="h-4 w-4 text-primary" aria-hidden="true" />
              <CardTitle className="text-base">Filtro temporal das vendas</CardTitle>
            </div>
            <p className="text-xs font-mono tabular-nums text-muted-foreground">
              Período ativo: {formatarDataBR(appliedFilter.dataInicio)} a{' '}
              {formatarDataBR(appliedFilter.dataFim)} · Agrupamento: {granularityLabel}
            </p>
          </div>
          <CardDescription>
            Altera os indicadores comerciais de vendas, evolução temporal e rankings. A situação
            atual do estoque permanece sempre baseada no saldo presente.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          {/* Presets */}
          <div className="flex flex-wrap gap-2" role="group" aria-label="Períodos predefinidos">
            {PRESETS_PERIODO_DASHBOARD.map((codigo) => (
              <Button
                key={codigo}
                type="button"
                variant={preset === codigo ? 'default' : 'outline'}
                size="sm"
                onClick={() => selectPreset(codigo)}
              >
                {PRESET_PERIODO_META[codigo].rotulo}
              </Button>
            ))}
          </div>

          <div className="grid gap-4 border-t border-border pt-4 md:grid-cols-12 md:items-end">
            <div className="space-y-1.5 md:col-span-3">
              <Label htmlFor="dashboard-data-inicio">Data inicial</Label>
              <Input
                id="dashboard-data-inicio"
                type="date"
                value={draftInicio}
                onChange={(e) => updateDraftDates(e.target.value, draftFim)}
              />
            </div>

            <div className="space-y-1.5 md:col-span-3">
              <Label htmlFor="dashboard-data-fim">Data final</Label>
              <Input
                id="dashboard-data-fim"
                type="date"
                value={draftFim}
                onChange={(e) => updateDraftDates(draftInicio, e.target.value)}
              />
            </div>

            <div className="space-y-1.5 md:col-span-3">
              <Label htmlFor="dashboard-granularidade">Agrupamento do gráfico</Label>
              <select
                id="dashboard-granularidade"
                value={appliedFilter.granularidadePreferida}
                onChange={(e) =>
                  setGranularityPreference(e.target.value as PreferenciaGranularidade)
                }
                className="flex h-10 w-full rounded-md border border-input bg-card px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <option value="AUTO">
                  Automático ({GRANULARIDADE_META[effectiveGranularity].rotulo})
                </option>
                <option value="DAY">Diário</option>
                <option value="WEEK">Semanal</option>
                <option value="MONTH">Mensal</option>
              </select>
            </div>

            <div className="md:col-span-3">
              <Button type="button" className="w-full" onClick={() => void applyCustomPeriod()}>
                Aplicar período
              </Button>
            </div>
          </div>

          {filterError && (
            <Alert variant="destructive">
              <AlertTriangle className="h-4 w-4" aria-hidden="true" />
              <AlertTitle>Intervalo de datas inválido</AlertTitle>
              <AlertDescription>{filterError}</AlertDescription>
            </Alert>
          )}
        </CardContent>
      </Card>

      {/* Seção 1: Indicadores comerciais no período (Vendas) */}
      <section aria-labelledby="secao-vendas-titulo" className="space-y-6">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between">
          <div>
            <h2
              id="secao-vendas-titulo"
              className="font-display text-lg font-semibold text-foreground"
            >
              Desempenho comercial no período
            </h2>
            <p className="text-xs text-muted-foreground">
              Inclui vendas concluídas manuais e históricas importadas no intervalo selecionado.
              Vendas canceladas são excluídas.
            </p>
          </div>
          {salesData && salesData.resumo.vendasCanceladasPeriodo > 0 && (
            <p className="text-xs font-mono tabular-nums text-muted-foreground">
              {salesData.resumo.vendasCanceladasPeriodo} venda(s) cancelada(s) excluída(s) dos
              indicadores
            </p>
          )}
        </div>

        {/* Estado de erro independente para vendas */}
        {salesError ? (
          <Alert variant="destructive">
            <AlertTriangle className="h-4 w-4" aria-hidden="true" />
            <AlertTitle>Erro ao carregar indicadores de vendas</AlertTitle>
            <AlertDescription className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <span>{salesError}</span>
              <Button type="button" variant="outline" size="sm" onClick={() => void refetchSales()}>
                Tentar novamente
              </Button>
            </AlertDescription>
          </Alert>
        ) : isLoadingSales || !salesData ? (
          <div className="grid gap-4 md:grid-cols-4" aria-label="Carregando indicadores de vendas">
            {[1, 2, 3, 4].map((idx) => (
              <Card key={idx}>
                <CardHeader className="pb-2">
                  <div className="h-4 w-28 animate-pulse rounded bg-secondary" />
                </CardHeader>
                <CardContent>
                  <div className="h-8 w-36 animate-pulse rounded bg-secondary" />
                  <div className="mt-2 h-3 w-full animate-pulse rounded bg-secondary" />
                </CardContent>
              </Card>
            ))}
          </div>
        ) : (
          <>
            {/* Aviso explícito de cobertura temporal */}
            {!salesData.cobertura.temCoberturaCompleta && (
              <Alert>
                <Info className="h-4 w-4" aria-hidden="true" />
                <AlertTitle>
                  {salesData.cobertura.temCoberturaParcial
                    ? 'Cobertura temporal parcial no período selecionado'
                    : 'Cobertura temporal não confirmada para o período selecionado'}
                </AlertTitle>
                <AlertDescription className="space-y-2">
                  <p>
                    {salesData.cobertura.diasSemProgramacao > 0
                      ? `${salesData.cobertura.diasSemProgramacao} dia(s) ainda não possuem programação de dias de funcionamento configurada. `
                      : ''}
                    {salesData.cobertura.diasSemCobertura > 0
                      ? `${salesData.cobertura.diasSemCobertura} dia(s) até hoje estão sem declaração de cobertura completa (manual ou lote histórico completo). `
                      : ''}
                    Dias sem vendas fora da cobertura confirmada não são preenchidos como zero.
                  </p>
                  <div className="flex flex-wrap gap-4 text-xs font-medium">
                    <Link to="/configuracoes" className="text-primary hover:underline">
                      Configurar funcionamento e cobertura manual
                    </Link>
                    <Link to="/importacao-exportacao" className="text-primary hover:underline">
                      Importar vendas históricas
                    </Link>
                  </div>
                </AlertDescription>
              </Alert>
            )}

            {/* Cards KPI-001, KPI-002, KPI-004, KPI-003 */}
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
              {/* KPI-001 */}
              <Card>
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-muted-foreground">
                      KPI-001 · Faturamento líquido
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveKpiCode('KPI-001')}
                      className="inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground"
                      aria-label="Explicar KPI-001 Faturamento no período"
                    >
                      <HelpCircle className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </CardHeader>
                <CardContent>
                  <p
                    className="font-mono text-2xl font-bold tabular-nums text-foreground"
                    data-testid="kpi-001-valor"
                  >
                    {formatarMoedaBRL(salesData.resumo.faturamentoTotal)}
                  </p>
                  <p className="mt-1.5 text-xs text-muted-foreground">
                    {hasValidSalesInPeriod
                      ? 'Vendas concluídas após descontos registrados.'
                      : 'Nenhuma venda válida registrada neste período.'}
                  </p>
                </CardContent>
              </Card>

              {/* KPI-002 */}
              <Card>
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-muted-foreground">
                      KPI-002 · Quantidade de vendas
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveKpiCode('KPI-002')}
                      className="inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground"
                      aria-label="Explicar KPI-002 Quantidade de vendas"
                    >
                      <HelpCircle className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </CardHeader>
                <CardContent>
                  <p
                    className="font-mono text-2xl font-bold tabular-nums text-foreground"
                    data-testid="kpi-002-valor"
                  >
                    {salesData.resumo.quantidadeVendas}
                  </p>
                  <p className="mt-1.5 text-xs font-mono tabular-nums text-muted-foreground">
                    {salesData.resumo.vendasManuaisValidas} manuais ·{' '}
                    {salesData.resumo.vendasImportadasValidas} importadas
                  </p>
                </CardContent>
              </Card>

              {/* KPI-004 */}
              <Card>
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-muted-foreground">
                      KPI-004 · Ticket médio
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveKpiCode('KPI-004')}
                      className="inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground"
                      aria-label="Explicar KPI-004 Ticket médio"
                    >
                      <HelpCircle className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </CardHeader>
                <CardContent>
                  <p
                    className="font-mono text-2xl font-bold tabular-nums text-foreground"
                    data-testid="kpi-004-valor"
                  >
                    {salesData.resumo.ticketMedio === null
                      ? '—'
                      : formatarMoedaBRL(salesData.resumo.ticketMedio)}
                  </p>
                  <p className="mt-1.5 text-xs text-muted-foreground">
                    {salesData.resumo.ticketMedio === null
                      ? 'Indisponível sem vendas válidas (sem divisão por zero).'
                      : 'Média por transação válida concluída.'}
                  </p>
                </CardContent>
              </Card>

              {/* KPI-003 */}
              <Card>
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-muted-foreground">
                      KPI-003 · Quantidades por unidade
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveKpiCode('KPI-003')}
                      className="inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground"
                      aria-label="Explicar KPI-003 Quantidade comercializada"
                    >
                      <HelpCircle className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </CardHeader>
                <CardContent>
                  {salesData.quantidadesPorUnidade.length === 0 ? (
                    <>
                      <p className="font-mono text-xl font-semibold text-muted-foreground">—</p>
                      <p className="mt-1.5 text-xs text-muted-foreground">
                        Sem itens comercializados no período.
                      </p>
                    </>
                  ) : (
                    <div className="space-y-1" data-testid="kpi-003-lista">
                      {salesData.quantidadesPorUnidade.slice(0, 4).map((item) => (
                        <div
                          key={item.unidadeMedida}
                          className="flex items-center justify-between text-sm"
                        >
                          <span className="font-mono font-semibold tabular-nums text-foreground">
                            {formatarQuantidade(item.quantidadeTotal, item.unidadeMedida)}
                          </span>
                          <span className="text-xs text-muted-foreground">
                            {item.produtosDistintos} produto(s)
                          </span>
                        </div>
                      ))}
                      {salesData.quantidadesPorUnidade.length > 4 && (
                        <p className="text-xs text-muted-foreground">
                          +{salesData.quantidadesPorUnidade.length - 4} outra(s) unidade(s) abaixo
                        </p>
                      )}
                      <p className="pt-1 text-xs text-muted-foreground">
                        Unidades diferentes nunca são somadas entre si.
                      </p>
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>

            {/* Gráfico temporal */}
            <Card>
              <CardHeader>
                <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-2">
                    <BarChart2 className="h-4 w-4 text-primary" aria-hidden="true" />
                    <CardTitle className="text-base">
                      Evolução de faturamento e vendas ({granularityLabel})
                    </CardTitle>
                  </div>
                  <span className="text-xs font-mono tabular-nums text-muted-foreground">
                    {salesData.cobertura.diasFuncionamentoCobertos}/
                    {salesData.cobertura.diasFuncionamento} dia(s) de funcionamento com cobertura
                  </span>
                </div>
                <CardDescription>
                  Série construída no fuso America/Fortaleza. Intervalos sem vendas aparecem zerados
                  somente quando há cobertura completa confirmada em dias ativos.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {!hasTemporalPoints || (!hasValidSalesInPeriod && !hasAnyPlottableTemporalPoint) ? (
                  <div className="rounded-md border border-dashed border-border bg-secondary/30 p-8 text-center">
                    <p className="text-sm font-medium text-foreground">
                      Dados insuficientes para traçar evolução no período
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Não há vendas válidas nem dias de funcionamento com cobertura confirmada neste
                      intervalo. Registre novas vendas ou importe um histórico completo.
                    </p>
                  </div>
                ) : (
                  <EvolucaoTemporalChart
                    serie={salesData.serieTemporal}
                    granularidade={salesData.periodo.granularidade}
                  />
                )}
              </CardContent>
            </Card>

            {/* KPI-005 Ranking de produtos + F-005-06 Categorias */}
            <div className="grid gap-6 lg:grid-cols-2">
              {/* KPI-005 */}
              <Card>
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1">
                      <CardTitle className="text-base">KPI-005 · Produtos mais vendidos</CardTitle>
                      <CardDescription>
                        Compare por faturamento ou transações entre unidades diferentes; use
                        quantidade apenas dentro da mesma unidade.
                      </CardDescription>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveKpiCode('KPI-005')}
                      className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground"
                      aria-label="Explicar KPI-005 Produtos mais vendidos"
                    >
                      <HelpCircle className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-2">
                    <Button
                      type="button"
                      size="sm"
                      variant={rankingCriterio === 'FATURAMENTO' ? 'default' : 'outline'}
                      onClick={() => setRankingCriterio('FATURAMENTO')}
                    >
                      Por faturamento
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant={rankingCriterio === 'FREQUENCIA' ? 'default' : 'outline'}
                      onClick={() => setRankingCriterio('FREQUENCIA')}
                    >
                      Por frequência de vendas
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant={rankingCriterio === 'QUANTIDADE' ? 'default' : 'outline'}
                      onClick={() => setRankingCriterio('QUANTIDADE')}
                    >
                      Por quantidade (unidade)
                    </Button>
                  </div>

                  {rankingCriterio === 'QUANTIDADE' && availableUnits.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2 pt-2">
                      <span className="text-xs text-muted-foreground">Unidade comparada:</span>
                      {availableUnits.map((unidade) => (
                        <Button
                          key={unidade}
                          type="button"
                          size="sm"
                          variant={effectiveRankingUnit === unidade ? 'secondary' : 'ghost'}
                          onClick={() => setSelectedRankingUnit(unidade)}
                          className="font-mono"
                        >
                          {unidade}
                        </Button>
                      ))}
                    </div>
                  )}
                </CardHeader>

                <CardContent className="space-y-4">
                  {orderedRanking.length === 0 ? (
                    <div className="rounded-md border border-dashed border-border bg-secondary/30 p-6 text-center text-sm text-muted-foreground">
                      Sem vendas válidas no período para exibir o ranking de produtos.
                    </div>
                  ) : (
                    <>
                      <RankingProdutosChart
                        produtos={orderedRanking}
                        criterio={rankingCriterio}
                        unidadeQuantidade={effectiveRankingUnit ?? undefined}
                      />

                      <div className="overflow-x-auto border-t border-border pt-3">
                        <table className="w-full text-left text-xs">
                          <thead>
                            <tr className="border-b border-border text-muted-foreground">
                              <th className="py-2 pr-3 font-medium">Produto</th>
                              <th className="py-2 pr-3 font-medium">Qtd.</th>
                              <th className="py-2 pr-3 font-medium text-right">Faturamento</th>
                              <th className="py-2 font-medium text-right">Vendas</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-border">
                            {orderedRanking.slice(0, 6).map((item) => (
                              <tr key={item.produtoId}>
                                <td className="py-2 pr-3">
                                  <p className="font-medium text-foreground">{item.nome}</p>
                                  <p className="font-mono text-[11px] text-muted-foreground">
                                    {item.codigoReferencia} · {item.categoriaNome}
                                  </p>
                                </td>
                                <td className="py-2 pr-3 font-mono tabular-nums text-foreground whitespace-nowrap">
                                  {formatarQuantidade(item.quantidadeVendida, item.unidadeMedida)}
                                </td>
                                <td className="py-2 pr-3 font-mono tabular-nums text-right text-foreground whitespace-nowrap">
                                  {formatarMoedaBRL(item.faturamento)}
                                </td>
                                <td className="py-2 font-mono tabular-nums text-right text-muted-foreground">
                                  {item.frequenciaVendas}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </>
                  )}
                </CardContent>
              </Card>

              {/* Desempenho por categoria (F-005-06) */}
              <Card>
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1">
                      <CardTitle className="text-base">Desempenho por categoria</CardTitle>
                      <CardDescription>
                        Comparação por faturamento e frequência de vendas; volumes permanecem
                        segmentados por unidade compatível dentro de cada categoria.
                      </CardDescription>
                    </div>
                    <Link
                      to="/categorias"
                      className="text-xs font-medium text-primary hover:underline whitespace-nowrap"
                    >
                      Ver categorias
                    </Link>
                  </div>
                </CardHeader>

                <CardContent className="space-y-4">
                  {salesData.desempenhoCategorias.length === 0 ? (
                    <div className="rounded-md border border-dashed border-border bg-secondary/30 p-6 text-center text-sm text-muted-foreground">
                      Sem vendas válidas no período para comparar categorias.
                    </div>
                  ) : (
                    <>
                      <DesempenhoCategoriasChart categorias={salesData.desempenhoCategorias} />

                      <div className="overflow-x-auto border-t border-border pt-3">
                        <table className="w-full text-left text-xs">
                          <thead>
                            <tr className="border-b border-border text-muted-foreground">
                              <th className="py-2 pr-3 font-medium">Categoria</th>
                              <th className="py-2 pr-3 font-medium">Volumes por unidade</th>
                              <th className="py-2 pr-3 font-medium text-right">Faturamento</th>
                              <th className="py-2 font-medium text-right">Vendas</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-border">
                            {salesData.desempenhoCategorias.slice(0, 6).map((cat) => (
                              <tr key={cat.categoriaId ?? 'sem-categoria'}>
                                <td className="py-2 pr-3 font-medium text-foreground">
                                  {cat.categoriaNome}
                                </td>
                                <td className="py-2 pr-3 font-mono tabular-nums text-muted-foreground">
                                  {cat.quantidadesPorUnidade
                                    .map((q) =>
                                      formatarQuantidade(q.quantidadeVendida, q.unidadeMedida),
                                    )
                                    .join(' · ')}
                                </td>
                                <td className="py-2 pr-3 font-mono tabular-nums text-right text-foreground whitespace-nowrap">
                                  {formatarMoedaBRL(cat.faturamento)}
                                </td>
                                <td className="py-2 font-mono tabular-nums text-right text-muted-foreground">
                                  {cat.frequenciaVendas}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </>
                  )}
                </CardContent>
              </Card>
            </div>
          </>
        )}
      </section>

      {/* Seção 2: Situação atual do estoque (independente do filtro temporal - RF-027) */}
      <section
        aria-labelledby="secao-estoque-titulo"
        className="space-y-6 border-t border-border pt-6"
      >
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2
              id="secao-estoque-titulo"
              className="font-display text-lg font-semibold text-foreground"
            >
              Situação atual do estoque
            </h2>
            <p className="text-xs text-muted-foreground">
              Baseada no saldo disponível presente (produtos ativos apenas). Não é alterada pelo
              filtro de período das vendas.
            </p>
          </div>
          <Button asChild variant="outline" size="sm">
            <Link to="/estoque">
              <span>Gerenciar estoque</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </Button>
        </div>

        {stockError ? (
          <Alert variant="destructive">
            <AlertTriangle className="h-4 w-4" aria-hidden="true" />
            <AlertTitle>Erro ao carregar situação atual do estoque</AlertTitle>
            <AlertDescription className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <span>{stockError}</span>
              <Button type="button" variant="outline" size="sm" onClick={() => void refetchStock()}>
                Tentar novamente
              </Button>
            </AlertDescription>
          </Alert>
        ) : isLoadingStock || !stockData ? (
          <div className="grid gap-4 md:grid-cols-3" aria-label="Carregando indicadores de estoque">
            {[1, 2, 3].map((idx) => (
              <Card key={idx}>
                <CardHeader className="pb-2">
                  <div className="h-4 w-32 animate-pulse rounded bg-secondary" />
                </CardHeader>
                <CardContent>
                  <div className="h-8 w-24 animate-pulse rounded bg-secondary" />
                  <div className="mt-2 h-3 w-full animate-pulse rounded bg-secondary" />
                </CardContent>
              </Card>
            ))}
          </div>
        ) : (
          <>
            <div className="grid gap-4 md:grid-cols-3">
              {/* KPI-006 */}
              <Card>
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-muted-foreground">
                      KPI-006 · Produtos com estoque baixo
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveKpiCode('KPI-006')}
                      className="inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground"
                      aria-label="Explicar KPI-006 Produtos com estoque baixo"
                    >
                      <HelpCircle className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </CardHeader>
                <CardContent>
                  <p
                    className={cn(
                      'font-mono text-2xl font-bold tabular-nums',
                      stockData.resumo.produtosEstoqueBaixo > 0
                        ? 'text-amber-700'
                        : 'text-foreground',
                    )}
                    data-testid="kpi-006-valor"
                  >
                    {stockData.resumo.produtosEstoqueBaixo}
                  </p>
                  <p className="mt-1.5 text-xs text-muted-foreground">
                    Produtos ativos com 0 &lt; saldo &le; estoque mínimo.
                  </p>
                </CardContent>
              </Card>

              {/* KPI-007 */}
              <Card>
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-muted-foreground">
                      KPI-007 · Produtos sem estoque
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveKpiCode('KPI-007')}
                      className="inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground"
                      aria-label="Explicar KPI-007 Produtos sem estoque"
                    >
                      <HelpCircle className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </CardHeader>
                <CardContent>
                  <p
                    className={cn(
                      'font-mono text-2xl font-bold tabular-nums',
                      stockData.resumo.produtosSemEstoque > 0
                        ? 'text-destructive'
                        : 'text-foreground',
                    )}
                    data-testid="kpi-007-valor"
                  >
                    {stockData.resumo.produtosSemEstoque}
                  </p>
                  <p className="mt-1.5 text-xs text-muted-foreground">
                    Produtos ativos atualmente com saldo zerado.
                  </p>
                </CardContent>
              </Card>

              {/* KPI-008 */}
              <Card>
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-muted-foreground">
                      KPI-008 · Valor estimado do estoque
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveKpiCode('KPI-008')}
                      className="inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground"
                      aria-label="Explicar KPI-008 Valor estimado do estoque"
                    >
                      <HelpCircle className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </CardHeader>
                <CardContent>
                  <p
                    className="font-mono text-2xl font-bold tabular-nums text-foreground"
                    data-testid="kpi-008-valor"
                  >
                    {stockData.resumo.valorEstimadoEstoque === null
                      ? 'Indisponível'
                      : formatarMoedaBRL(stockData.resumo.valorEstimadoEstoque)}
                  </p>
                  <p className="mt-1.5 text-xs text-muted-foreground">
                    {stockData.resumo.totalProdutosAtivos === 0
                      ? 'Nenhum produto ativo cadastrado.'
                      : stockData.resumo.produtosSemCusto === 0
                        ? `Calculado sobre todos os ${stockData.resumo.produtosComCusto} produto(s) ativo(s).`
                        : `${stockData.resumo.produtosComCusto} de ${stockData.resumo.totalProdutosAtivos} produto(s) ativo(s) com custo conhecido.`}
                  </p>
                </CardContent>
              </Card>
            </div>

            {/* Aviso explícito quando houver produtos sem custo informado */}
            {stockData.resumo.produtosSemCusto > 0 && (
              <Alert>
                <AlertTriangle className="h-4 w-4 text-amber-700" aria-hidden="true" />
                <AlertTitle>Valorização parcial por ausência de custo unitário</AlertTitle>
                <AlertDescription className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <span>
                    {stockData.resumo.produtosSemCusto} produto(s) ativo(s) não possuem custo
                    unitário cadastrado
                    {stockData.resumo.produtosComSaldoSemCusto > 0
                      ? ` (${stockData.resumo.produtosComSaldoSemCusto} com saldo positivo em estoque)`
                      : ''}
                    . O valor exibido não representa a totalidade do estoque.
                  </span>
                  <Link
                    to="/produtos"
                    className="text-xs font-medium text-primary hover:underline whitespace-nowrap"
                  >
                    Informar custos em Produtos
                  </Link>
                </AlertDescription>
              </Alert>
            )}

            {/* Lista resumida de alertas de reposição (F-005-09) */}
            <Card>
              <CardHeader className="pb-3">
                <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-2">
                    <PackageX className="h-4 w-4 text-amber-700" aria-hidden="true" />
                    <CardTitle className="text-base">
                      Alertas de reposição (produtos ativos)
                    </CardTitle>
                  </div>
                  <span className="text-xs font-mono tabular-nums text-muted-foreground">
                    {stockData.resumo.totalProdutosAtivos} ativo(s) ·{' '}
                    {stockData.resumo.totalProdutosInativos} inativo(s) fora dos alertas
                  </span>
                </div>
                <CardDescription>
                  Lista somente leitura ordenada por prioridade de reposição. Para registrar entrada
                  ou ajuste, acesse o módulo de Estoque.
                </CardDescription>
              </CardHeader>

              <CardContent>
                {stockData.resumo.totalProdutosAtivos === 0 ? (
                  <div className="rounded-md border border-dashed border-border bg-secondary/30 p-6 text-center text-sm text-muted-foreground">
                    Nenhum produto ativo cadastrado ainda.{' '}
                    <Link to="/produtos" className="font-medium text-primary hover:underline">
                      Cadastrar produtos
                    </Link>
                  </div>
                ) : stockData.alertasReposicao.length === 0 ? (
                  <div className="flex items-center gap-2.5 rounded-md border border-border bg-secondary/30 p-4 text-sm text-foreground">
                    <PackageCheck
                      className="h-4 w-4 text-emerald-700 shrink-0"
                      aria-hidden="true"
                    />
                    <span>
                      Todos os {stockData.resumo.totalProdutosAtivos} produto(s) ativo(s) estão com
                      saldo acima do estoque mínimo.
                    </span>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead>
                        <tr className="border-b border-border text-xs text-muted-foreground">
                          <th className="py-2.5 pr-4 font-medium">Produto</th>
                          <th className="py-2.5 pr-4 font-medium">Categoria</th>
                          <th className="py-2.5 pr-4 font-medium text-right">Saldo atual</th>
                          <th className="py-2.5 pr-4 font-medium text-right">Mínimo</th>
                          <th className="py-2.5 font-medium text-right">Situação</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {stockData.alertasReposicao.map((alerta) => (
                          <tr key={alerta.produtoId}>
                            <td className="py-2.5 pr-4">
                              <p className="font-medium text-foreground">{alerta.nome}</p>
                              <p className="font-mono text-xs text-muted-foreground">
                                {alerta.codigoReferencia}
                              </p>
                            </td>
                            <td className="py-2.5 pr-4 text-xs text-muted-foreground">
                              {alerta.categoriaNome}
                            </td>
                            <td className="py-2.5 pr-4 text-right font-mono tabular-nums text-foreground whitespace-nowrap">
                              {formatarQuantidade(alerta.estoqueAtual, alerta.unidadeMedida)}
                            </td>
                            <td className="py-2.5 pr-4 text-right font-mono tabular-nums text-muted-foreground whitespace-nowrap">
                              {formatarQuantidade(alerta.estoqueMinimo, alerta.unidadeMedida)}
                            </td>
                            <td className="py-2.5 text-right text-xs font-medium whitespace-nowrap">
                              {alerta.situacaoEstoque === 'SEM_ESTOQUE' ? (
                                <span className="text-destructive">Sem estoque</span>
                              ) : (
                                <span className="text-amber-700">Estoque baixo</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>
          </>
        )}
      </section>

      <KpiExplanationDialog
        definition={activeKpiDefinition}
        onClose={() => setActiveKpiCode(null)}
      />
    </div>
  );
}
