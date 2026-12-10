import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { useAuthContext } from '@/app/providers/AuthContext';
import { useAppServices } from '@/app/providers/ServiceContainerContext';
import {
  obterIntervaloPresetDashboard,
  periodoDashboardSchema,
  resolverGranularidadeTemporal,
  type CodigoKPI,
  type PeriodoDashboardFiltro,
  type PreferenciaGranularidade,
  type PresetPeriodoDashboard,
} from '@/modules/dashboard/model/dashboard.types';
import { isAppError } from '@/shared/types/errors';

export const DASHBOARD_SALES_QUERY_KEY = 'dashboard-sales';
export const DASHBOARD_STOCK_QUERY_KEY = 'dashboard-stock';

function resolveErrorMessage(error: unknown, fallback: string): string {
  if (isAppError(error)) return error.message;
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}

export function useDashboardController() {
  const { dashboardService } = useAppServices();
  const { user, establishment } = useAuthContext();

  const initialRange = useMemo(() => obterIntervaloPresetDashboard('ULTIMOS_30_DIAS'), []);

  const [preset, setPreset] = useState<PresetPeriodoDashboard>('ULTIMOS_30_DIAS');
  const [appliedFilter, setAppliedFilter] = useState<PeriodoDashboardFiltro>({
    dataInicio: initialRange.dataInicio,
    dataFim: initialRange.dataFim,
    granularidadePreferida: 'AUTO',
  });
  const [draftInicio, setDraftInicio] = useState<string>(initialRange.dataInicio);
  const [draftFim, setDraftFim] = useState<string>(initialRange.dataFim);
  const [filterError, setFilterError] = useState<string | null>(null);

  const userId = user?.id ?? null;
  const enabled = Boolean(userId && establishment);

  const effectiveGranularity = useMemo(
    () =>
      resolverGranularidadeTemporal(
        appliedFilter.dataInicio,
        appliedFilter.dataFim,
        appliedFilter.granularidadePreferida,
      ),
    [appliedFilter],
  );

  // Consulta de vendas depende exclusivamente do período selecionado e da granularidade
  const salesQuery = useQuery({
    queryKey: [
      DASHBOARD_SALES_QUERY_KEY,
      userId,
      appliedFilter.dataInicio,
      appliedFilter.dataFim,
      appliedFilter.granularidadePreferida,
    ],
    queryFn: () => dashboardService.obterIndicadoresVendas(appliedFilter),
    enabled,
  });

  // Consulta de estoque atual é intencionalmente independente do filtro temporal das vendas (RF-027)
  const stockQuery = useQuery({
    queryKey: [DASHBOARD_STOCK_QUERY_KEY, userId],
    queryFn: () => dashboardService.obterSituacaoEstoqueAtual(),
    enabled,
  });

  const selectPreset = (novoPreset: PresetPeriodoDashboard) => {
    setFilterError(null);
    setPreset(novoPreset);
    if (novoPreset === 'PERSONALIZADO') {
      return;
    }
    const intervalo = obterIntervaloPresetDashboard(novoPreset);
    setDraftInicio(intervalo.dataInicio);
    setDraftFim(intervalo.dataFim);
    setAppliedFilter((prev) => ({
      ...prev,
      dataInicio: intervalo.dataInicio,
      dataFim: intervalo.dataFim,
    }));
  };

  const updateDraftDates = (inicio: string, fim: string) => {
    setPreset('PERSONALIZADO');
    setDraftInicio(inicio);
    setDraftFim(fim);
    if (filterError) {
      setFilterError(null);
    }
  };

  const applyCustomPeriod = (): boolean => {
    const parsed = periodoDashboardSchema.safeParse({
      dataInicio: draftInicio,
      dataFim: draftFim,
    });

    if (!parsed.success) {
      const msg = parsed.error.issues[0]?.message ?? 'Informe um período válido.';
      setFilterError(msg);
      return false;
    }

    setFilterError(null);
    setPreset('PERSONALIZADO');
    setAppliedFilter((prev) => ({
      ...prev,
      dataInicio: parsed.data.dataInicio,
      dataFim: parsed.data.dataFim,
    }));
    return true;
  };

  const setGranularityPreference = (preferencia: PreferenciaGranularidade) => {
    setAppliedFilter((prev) => ({
      ...prev,
      granularidadePreferida: preferencia,
    }));
  };

  const getKpiDefinition = (codigo: CodigoKPI) => dashboardService.obterExplicacaoKpi(codigo);

  const refreshAll = async () => {
    await Promise.all([salesQuery.refetch(), stockQuery.refetch()]);
  };

  return {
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
    salesData: salesQuery.data ?? null,
    isLoadingSales: salesQuery.isLoading,
    isFetchingSales: salesQuery.isFetching,
    salesError: salesQuery.error
      ? resolveErrorMessage(salesQuery.error, 'Não foi possível carregar os indicadores de vendas.')
      : null,
    refetchSales: salesQuery.refetch,
    stockData: stockQuery.data ?? null,
    isLoadingStock: stockQuery.isLoading,
    isFetchingStock: stockQuery.isFetching,
    stockError: stockQuery.error
      ? resolveErrorMessage(stockQuery.error, 'Não foi possível carregar a situação do estoque.')
      : null,
    refetchStock: stockQuery.refetch,
    refreshAll,
  };
}
