import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useAuthContext } from '@/app/providers/AuthContext';
import { useAppServices } from '@/app/providers/ServiceContainerContext';
import {
  ANALYTICS_ANALYSIS_QUERY_KEY,
  ANALYTICS_FILTER_OPTIONS_QUERY_KEY,
} from '@/modules/analytics/controller/useAnalyticsController';
import {
  DASHBOARD_SALES_QUERY_KEY,
  DASHBOARD_STOCK_QUERY_KEY,
} from '@/modules/dashboard/controller/useDashboardController';
import {
  CATEGORIES_QUERY_KEY,
  PRODUCTS_QUERY_KEY,
} from '@/modules/products/controller/useCategoriesController';
import type {
  CriarProdutoInput,
  EditarProdutoInput,
  FiltroProdutos,
} from '@/modules/products/model/product.types';
import { isAppError } from '@/shared/types/errors';

function resolveErrorMessage(error: unknown, fallback: string): string {
  if (isAppError(error)) return error.message;
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}

export function useProductsController(filtro: FiltroProdutos = {}) {
  const { productService } = useAppServices();
  const { user, establishment } = useAuthContext();
  const queryClient = useQueryClient();

  const userId = user?.id ?? null;
  const enabled = Boolean(userId && establishment);

  const productsQuery = useQuery({
    queryKey: [
      PRODUCTS_QUERY_KEY,
      userId,
      filtro.busca ?? '',
      filtro.categoriaId ?? 'TODAS',
      filtro.status ?? 'TODOS',
      filtro.unidade ?? 'TODAS',
      filtro.ordenacao ?? 'nome_asc',
    ],
    queryFn: () => productService.listarProdutos(filtro),
    enabled,
  });

  const allCategoriesQuery = useQuery({
    queryKey: [CATEGORIES_QUERY_KEY, userId, 'ALL_FOR_PRODUCTS'],
    queryFn: () => productService.listarCategorias(),
    enabled,
  });

  const invalidateCatalog = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: [PRODUCTS_QUERY_KEY, userId] }),
      queryClient.invalidateQueries({ queryKey: [CATEGORIES_QUERY_KEY, userId] }),
      queryClient.invalidateQueries({ queryKey: [DASHBOARD_STOCK_QUERY_KEY, userId] }),
      queryClient.invalidateQueries({ queryKey: [DASHBOARD_SALES_QUERY_KEY, userId] }),
      queryClient.invalidateQueries({ queryKey: [ANALYTICS_FILTER_OPTIONS_QUERY_KEY, userId] }),
      queryClient.invalidateQueries({ queryKey: [ANALYTICS_ANALYSIS_QUERY_KEY, userId] }),
    ]);
  };

  const createMutation = useMutation({
    mutationFn: (input: CriarProdutoInput) => productService.criarProduto(input),
    onSuccess: async (produto) => {
      await invalidateCatalog();
      const comSaldo = produto.estoqueAtual > 0 ? ' com movimentação de abertura registrada' : '';
      toast.success(
        `Produto "${produto.nome}" (${produto.codigoReferencia}) cadastrado${comSaldo}.`,
      );
    },
    onError: (error) => {
      toast.error(resolveErrorMessage(error, 'Não foi possível cadastrar o produto.'));
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, input }: { id: string; input: EditarProdutoInput }) =>
      productService.atualizarProduto(id, input),
    onSuccess: async (produto) => {
      await invalidateCatalog();
      toast.success(`Produto "${produto.nome}" atualizado.`);
    },
    onError: (error) => {
      toast.error(resolveErrorMessage(error, 'Não foi possível atualizar o produto.'));
    },
  });

  const toggleStatusMutation = useMutation({
    mutationFn: ({ id, ativo }: { id: string; ativo: boolean }) =>
      productService.alternarStatusProduto(id, ativo),
    onSuccess: async (produto) => {
      await invalidateCatalog();
      toast.success(
        produto.ativo
          ? `Produto "${produto.nome}" reativado.`
          : `Produto "${produto.nome}" desativado. Histórico preservado.`,
      );
    },
    onError: (error) => {
      toast.error(resolveErrorMessage(error, 'Não foi possível alterar a situação do produto.'));
    },
  });

  const allCategories = allCategoriesQuery.data ?? [];
  const activeCategories = allCategories.filter((c) => c.ativa);

  return {
    products: productsQuery.data ?? [],
    allCategories,
    activeCategories,
    isLoading: productsQuery.isLoading || allCategoriesQuery.isLoading,
    isFetching: productsQuery.isFetching,
    loadError: productsQuery.error
      ? resolveErrorMessage(productsQuery.error, 'Falha ao carregar os produtos.')
      : null,
    refetchProducts: productsQuery.refetch,
    createProduct: createMutation.mutateAsync,
    isCreating: createMutation.isPending,
    createError: createMutation.error
      ? resolveErrorMessage(createMutation.error, 'Falha ao cadastrar produto.')
      : null,
    resetCreateError: createMutation.reset,
    updateProduct: updateMutation.mutateAsync,
    isUpdating: updateMutation.isPending,
    updateError: updateMutation.error
      ? resolveErrorMessage(updateMutation.error, 'Falha ao atualizar produto.')
      : null,
    resetUpdateError: updateMutation.reset,
    toggleProductStatus: toggleStatusMutation.mutateAsync,
    isTogglingStatus: toggleStatusMutation.isPending,
  };
}
