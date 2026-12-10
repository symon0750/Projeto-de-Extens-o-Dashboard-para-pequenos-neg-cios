import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useAuthContext } from '@/app/providers/AuthContext';
import { useAppServices } from '@/app/providers/ServiceContainerContext';
import {
  ANALYTICS_ANALYSIS_QUERY_KEY,
  ANALYTICS_FILTER_OPTIONS_QUERY_KEY,
} from '@/modules/analytics/controller/useAnalyticsController';
import { DASHBOARD_SALES_QUERY_KEY } from '@/modules/dashboard/controller/useDashboardController';
import type { FiltroCategorias } from '@/modules/products/model/product.types';
import { isAppError } from '@/shared/types/errors';

export const CATEGORIES_QUERY_KEY = 'categories';
export const PRODUCTS_QUERY_KEY = 'products';

function resolveErrorMessage(error: unknown, fallback: string): string {
  if (isAppError(error)) return error.message;
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}

export function useCategoriesController(filtro: FiltroCategorias = {}) {
  const { productService } = useAppServices();
  const { user, establishment } = useAuthContext();
  const queryClient = useQueryClient();

  const userId = user?.id ?? null;
  const enabled = Boolean(userId && establishment);

  const categoriesQuery = useQuery({
    queryKey: [CATEGORIES_QUERY_KEY, userId, filtro.busca ?? '', filtro.status ?? 'TODAS'],
    queryFn: () => productService.listarCategorias(filtro),
    enabled,
  });

  const invalidateCatalog = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: [CATEGORIES_QUERY_KEY, userId] }),
      queryClient.invalidateQueries({ queryKey: [PRODUCTS_QUERY_KEY, userId] }),
      queryClient.invalidateQueries({ queryKey: [DASHBOARD_SALES_QUERY_KEY, userId] }),
      queryClient.invalidateQueries({ queryKey: [ANALYTICS_FILTER_OPTIONS_QUERY_KEY, userId] }),
      queryClient.invalidateQueries({ queryKey: [ANALYTICS_ANALYSIS_QUERY_KEY, userId] }),
    ]);
  };

  const createMutation = useMutation({
    mutationFn: (nome: string) => productService.criarCategoria(nome),
    onSuccess: async (categoria) => {
      await invalidateCatalog();
      toast.success(`Categoria "${categoria.nome}" cadastrada.`);
    },
    onError: (error) => {
      toast.error(resolveErrorMessage(error, 'Não foi possível cadastrar a categoria.'));
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, nome, ativa }: { id: string; nome: string; ativa: boolean }) =>
      productService.atualizarCategoria(id, { nome, ativa }),
    onSuccess: async (categoria) => {
      await invalidateCatalog();
      toast.success(`Categoria "${categoria.nome}" atualizada.`);
    },
    onError: (error) => {
      toast.error(resolveErrorMessage(error, 'Não foi possível atualizar a categoria.'));
    },
  });

  const toggleStatusMutation = useMutation({
    mutationFn: ({ id, ativa }: { id: string; ativa: boolean }) =>
      productService.alternarStatusCategoria(id, ativa),
    onSuccess: async (categoria) => {
      await invalidateCatalog();
      toast.success(
        categoria.ativa
          ? `Categoria "${categoria.nome}" reativada.`
          : `Categoria "${categoria.nome}" desativada. Produtos vinculados preservados.`,
      );
    },
    onError: (error) => {
      toast.error(resolveErrorMessage(error, 'Não foi possível alterar a situação da categoria.'));
    },
  });

  return {
    categories: categoriesQuery.data ?? [],
    isLoading: categoriesQuery.isLoading,
    isFetching: categoriesQuery.isFetching,
    loadError: categoriesQuery.error
      ? resolveErrorMessage(categoriesQuery.error, 'Falha ao carregar categorias.')
      : null,
    refetchCategories: categoriesQuery.refetch,
    createCategory: createMutation.mutateAsync,
    isCreating: createMutation.isPending,
    createError: createMutation.error
      ? resolveErrorMessage(createMutation.error, 'Falha ao criar categoria.')
      : null,
    resetCreateError: createMutation.reset,
    updateCategory: updateMutation.mutateAsync,
    isUpdating: updateMutation.isPending,
    updateError: updateMutation.error
      ? resolveErrorMessage(updateMutation.error, 'Falha ao atualizar categoria.')
      : null,
    resetUpdateError: updateMutation.reset,
    toggleCategoryStatus: toggleStatusMutation.mutateAsync,
    isTogglingStatus: toggleStatusMutation.isPending,
  };
}
