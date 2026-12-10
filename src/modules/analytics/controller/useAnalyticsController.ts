import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { useAuthContext } from '@/app/providers/AuthContext';
import { useAppServices } from '@/app/providers/ServiceContainerContext';
import {
  filtroAnaliseSchema,
  obterIntervaloPresetAnalise,
  type AgrupamentoTemporal,
  type CodigoExplicacaoEstatistica,
  type FiltroAnaliseEstatistica,
  type ModoSelecaoProdutos,
  type PresetPeriodoAnalise,
  type VariavelAnalise,
} from '@/modules/analytics/model/analytics.types';
import { isAppError } from '@/shared/types/errors';

export const ANALYTICS_FILTER_OPTIONS_QUERY_KEY = 'analytics-filter-options';
export const ANALYTICS_ANALYSIS_QUERY_KEY = 'analytics-analysis';

function resolveErrorMessage(error: unknown, fallback: string): string {
  if (isAppError(error)) return error.message;
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}

export function useAnalyticsController() {
  const { analyticsService } = useAppServices();
  const { user, establishment } = useAuthContext();

  const initialRange = useMemo(() => obterIntervaloPresetAnalise('ULTIMOS_30_DIAS'), []);

  const [preset, setPreset] = useState<PresetPeriodoAnalise>('ULTIMOS_30_DIAS');
  const [appliedFilter, setAppliedFilter] = useState<FiltroAnaliseEstatistica>({
    dataInicio: initialRange.dataInicio,
    dataFim: initialRange.dataFim,
    modoSelecao: 'TODOS',
    categoriaFiltro: 'TODAS',
    produtoIds: [],
    variavel: 'FATURAMENTO',
    agrupamento: 'DAY',
  });

  const [draftInicio, setDraftInicio] = useState<string>(initialRange.dataInicio);
  const [draftFim, setDraftFim] = useState<string>(initialRange.dataFim);
  const [draftModoSelecao, setDraftModoSelecao] = useState<ModoSelecaoProdutos>('TODOS');
  const [draftCategoriaFiltro, setDraftCategoriaFiltro] = useState<string>('TODAS');
  const [draftProdutoIds, setDraftProdutoIds] = useState<string[]>([]);
  const [draftVariavel, setDraftVariavel] = useState<VariavelAnalise>('FATURAMENTO');
  const [draftAgrupamento, setDraftAgrupamento] = useState<AgrupamentoTemporal>('DAY');
  const [filterError, setFilterError] = useState<string | null>(null);

  const userId = user?.id ?? null;
  const enabled = Boolean(userId && establishment);

  const optionsQuery = useQuery({
    queryKey: [ANALYTICS_FILTER_OPTIONS_QUERY_KEY, userId],
    queryFn: () => analyticsService.obterOpcoesFiltro(),
    enabled,
  });

  const analysisQuery = useQuery({
    queryKey: [
      ANALYTICS_ANALYSIS_QUERY_KEY,
      userId,
      appliedFilter.dataInicio,
      appliedFilter.dataFim,
      appliedFilter.modoSelecao,
      appliedFilter.categoriaFiltro,
      appliedFilter.produtoIds.join(','),
      appliedFilter.variavel,
      appliedFilter.agrupamento,
    ],
    queryFn: () => analyticsService.analisarDadosComerciais(appliedFilter),
    enabled,
  });

  const produtosDisponiveisPorCategoria = useMemo(() => {
    const todos = optionsQuery.data?.produtos ?? [];
    if (draftCategoriaFiltro === 'TODAS') {
      return todos;
    }
    if (draftCategoriaFiltro === 'SEM_CATEGORIA') {
      return todos.filter((p) => p.categoriaId === null);
    }
    return todos.filter((p) => p.categoriaId === draftCategoriaFiltro);
  }, [optionsQuery.data, draftCategoriaFiltro]);

  const tryCommitFilter = (next: FiltroAnaliseEstatistica): boolean => {
    const parsed = filtroAnaliseSchema.safeParse(next);
    if (!parsed.success) {
      setFilterError(parsed.error.issues[0]?.message ?? 'Parâmetros de filtro inválidos.');
      return false;
    }
    setFilterError(null);
    setAppliedFilter(parsed.data);
    return true;
  };

  const selectPreset = (novoPreset: PresetPeriodoAnalise) => {
    setPreset(novoPreset);
    if (novoPreset === 'PERSONALIZADO') {
      return;
    }
    const intervalo = obterIntervaloPresetAnalise(novoPreset);
    setDraftInicio(intervalo.dataInicio);
    setDraftFim(intervalo.dataFim);
    tryCommitFilter({
      dataInicio: intervalo.dataInicio,
      dataFim: intervalo.dataFim,
      modoSelecao: draftModoSelecao,
      categoriaFiltro: draftCategoriaFiltro,
      produtoIds: draftProdutoIds,
      variavel: draftVariavel,
      agrupamento: draftAgrupamento,
    });
  };

  const updateDraftDates = (inicio: string, fim: string) => {
    setPreset('PERSONALIZADO');
    setDraftInicio(inicio);
    setDraftFim(fim);
    if (filterError) setFilterError(null);
  };

  const updateCategoryFilter = (novaCategoria: string) => {
    setDraftCategoriaFiltro(novaCategoria);
    const todos = optionsQuery.data?.produtos ?? [];
    const filtrados =
      novaCategoria === 'TODAS'
        ? todos
        : novaCategoria === 'SEM_CATEGORIA'
          ? todos.filter((p) => p.categoriaId === null)
          : todos.filter((p) => p.categoriaId === novaCategoria);

    const idsPermitidos = new Set(filtrados.map((p) => p.id));
    let nextProdutoIds = draftProdutoIds.filter((id) => idsPermitidos.has(id));

    if (draftModoSelecao === 'UM' && nextProdutoIds.length === 0 && filtrados.length > 0) {
      nextProdutoIds = [filtrados[0].id];
    }

    setDraftProdutoIds(nextProdutoIds);
    setFilterError(null);

    if (
      draftModoSelecao === 'TODOS' ||
      (draftModoSelecao === 'UM' && nextProdutoIds.length === 1) ||
      (draftModoSelecao === 'VARIOS' && nextProdutoIds.length > 0)
    ) {
      tryCommitFilter({
        dataInicio: draftInicio,
        dataFim: draftFim,
        modoSelecao: draftModoSelecao,
        categoriaFiltro: novaCategoria,
        produtoIds: draftModoSelecao === 'TODOS' ? [] : nextProdutoIds,
        variavel: draftVariavel,
        agrupamento: draftAgrupamento,
      });
    }
  };

  const updateModoSelecao = (novoModo: ModoSelecaoProdutos) => {
    setDraftModoSelecao(novoModo);
    setFilterError(null);

    if (novoModo === 'TODOS') {
      setDraftProdutoIds([]);
      tryCommitFilter({
        dataInicio: draftInicio,
        dataFim: draftFim,
        modoSelecao: 'TODOS',
        categoriaFiltro: draftCategoriaFiltro,
        produtoIds: [],
        variavel: draftVariavel,
        agrupamento: draftAgrupamento,
      });
      return;
    }

    if (novoModo === 'UM') {
      const primeiroDisponivel = produtosDisponiveisPorCategoria[0]?.id;
      const selecionado =
        draftProdutoIds.find((id) => produtosDisponiveisPorCategoria.some((p) => p.id === id)) ??
        primeiroDisponivel;
      const nextIds = selecionado ? [selecionado] : [];
      setDraftProdutoIds(nextIds);
      if (nextIds.length === 1) {
        tryCommitFilter({
          dataInicio: draftInicio,
          dataFim: draftFim,
          modoSelecao: 'UM',
          categoriaFiltro: draftCategoriaFiltro,
          produtoIds: nextIds,
          variavel: draftVariavel,
          agrupamento: draftAgrupamento,
        });
      } else {
        setFilterError('Não há produtos disponíveis nesta categoria para seleção única.');
      }
      return;
    }

    // VARIOS: se vazio, pré-seleciona até 2 produtos visíveis para evitar estado bloqueado sem perder flexibilidade
    if (draftProdutoIds.length === 0 && produtosDisponiveisPorCategoria.length > 0) {
      const iniciais = produtosDisponiveisPorCategoria.slice(0, 2).map((p) => p.id);
      setDraftProdutoIds(iniciais);
      tryCommitFilter({
        dataInicio: draftInicio,
        dataFim: draftFim,
        modoSelecao: 'VARIOS',
        categoriaFiltro: draftCategoriaFiltro,
        produtoIds: iniciais,
        variavel: draftVariavel,
        agrupamento: draftAgrupamento,
      });
    } else if (draftProdutoIds.length > 0) {
      tryCommitFilter({
        dataInicio: draftInicio,
        dataFim: draftFim,
        modoSelecao: 'VARIOS',
        categoriaFiltro: draftCategoriaFiltro,
        produtoIds: draftProdutoIds,
        variavel: draftVariavel,
        agrupamento: draftAgrupamento,
      });
    }
  };

  const selectSingleProduct = (produtoId: string) => {
    const nextIds = produtoId ? [produtoId] : [];
    setDraftProdutoIds(nextIds);
    if (draftModoSelecao === 'UM' && nextIds.length === 1) {
      tryCommitFilter({
        dataInicio: draftInicio,
        dataFim: draftFim,
        modoSelecao: 'UM',
        categoriaFiltro: draftCategoriaFiltro,
        produtoIds: nextIds,
        variavel: draftVariavel,
        agrupamento: draftAgrupamento,
      });
    }
  };

  const toggleMultiProduct = (produtoId: string) => {
    const exists = draftProdutoIds.includes(produtoId);
    const nextIds = exists
      ? draftProdutoIds.filter((id) => id !== produtoId)
      : [...draftProdutoIds, produtoId];
    setDraftProdutoIds(nextIds);
    if (nextIds.length > 0) {
      tryCommitFilter({
        dataInicio: draftInicio,
        dataFim: draftFim,
        modoSelecao: 'VARIOS',
        categoriaFiltro: draftCategoriaFiltro,
        produtoIds: nextIds,
        variavel: draftVariavel,
        agrupamento: draftAgrupamento,
      });
    } else {
      setFilterError('Selecione pelo menos um produto para comparar.');
    }
  };

  const selectAllVisibleMulti = () => {
    const nextIds = produtosDisponiveisPorCategoria.map((p) => p.id);
    setDraftProdutoIds(nextIds);
    if (nextIds.length > 0) {
      tryCommitFilter({
        dataInicio: draftInicio,
        dataFim: draftFim,
        modoSelecao: 'VARIOS',
        categoriaFiltro: draftCategoriaFiltro,
        produtoIds: nextIds,
        variavel: draftVariavel,
        agrupamento: draftAgrupamento,
      });
    }
  };

  const clearMultiSelection = () => {
    setDraftProdutoIds([]);
    setFilterError('Selecione pelo menos um produto para comparar.');
  };

  const updateVariavel = (novaVariavel: VariavelAnalise) => {
    setDraftVariavel(novaVariavel);
    tryCommitFilter({
      dataInicio: draftInicio,
      dataFim: draftFim,
      modoSelecao: draftModoSelecao,
      categoriaFiltro: draftCategoriaFiltro,
      produtoIds: draftModoSelecao === 'TODOS' ? [] : draftProdutoIds,
      variavel: novaVariavel,
      agrupamento: draftAgrupamento,
    });
  };

  const updateAgrupamento = (novoAgrupamento: AgrupamentoTemporal) => {
    setDraftAgrupamento(novoAgrupamento);
    tryCommitFilter({
      dataInicio: draftInicio,
      dataFim: draftFim,
      modoSelecao: draftModoSelecao,
      categoriaFiltro: draftCategoriaFiltro,
      produtoIds: draftModoSelecao === 'TODOS' ? [] : draftProdutoIds,
      variavel: draftVariavel,
      agrupamento: novoAgrupamento,
    });
  };

  const applyFilters = (): boolean => {
    return tryCommitFilter({
      dataInicio: draftInicio,
      dataFim: draftFim,
      modoSelecao: draftModoSelecao,
      categoriaFiltro: draftCategoriaFiltro,
      produtoIds: draftModoSelecao === 'TODOS' ? [] : draftProdutoIds,
      variavel: draftVariavel,
      agrupamento: draftAgrupamento,
    });
  };

  const getExplanation = (codigo: CodigoExplicacaoEstatistica) =>
    analyticsService.obterExplicacaoMedida(codigo);

  const listExplanations = () => analyticsService.listarExplicacoesMedidas();

  const refreshAll = async () => {
    await Promise.all([optionsQuery.refetch(), analysisQuery.refetch()]);
  };

  return {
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
    options: optionsQuery.data ?? { categorias: [], produtos: [] },
    produtosDisponiveisPorCategoria,
    isLoadingOptions: optionsQuery.isLoading,
    optionsError: optionsQuery.error
      ? resolveErrorMessage(optionsQuery.error, 'Não foi possível carregar opções de produtos.')
      : null,
    analysis: analysisQuery.data ?? null,
    isLoadingAnalysis: analysisQuery.isLoading,
    isFetchingAnalysis: analysisQuery.isFetching,
    analysisError: analysisQuery.error
      ? resolveErrorMessage(analysisQuery.error, 'Não foi possível calcular a análise estatística.')
      : null,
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
    refetchAnalysis: analysisQuery.refetch,
  };
}
