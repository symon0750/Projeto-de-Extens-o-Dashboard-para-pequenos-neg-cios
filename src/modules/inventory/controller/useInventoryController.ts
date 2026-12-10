import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useAuthContext } from '@/app/providers/AuthContext';
import { useAppServices } from '@/app/providers/ServiceContainerContext';
import { DASHBOARD_STOCK_QUERY_KEY } from '@/modules/dashboard/controller/useDashboardController';
import type {
  FiltroMovimentacoesEstoque,
  FiltroSaldosEstoque,
  RegistrarMovimentacaoManualInput,
} from '@/modules/inventory/model/inventory.types';
import { PRODUCTS_QUERY_KEY } from '@/modules/products/controller/useCategoriesController';
import { isAppError } from '@/shared/types/errors';

export const INVENTORY_BALANCES_QUERY_KEY = 'inventory-balances';
export const INVENTORY_MOVEMENTS_QUERY_KEY = 'inventory-movements';

function resolveErrorMessage(error: unknown, fallback: string): string {
  if (isAppError(error)) return error.message;
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}

export function useInventoryController(
  filtroSaldos: FiltroSaldosEstoque = {},
  filtroMovimentacoes: FiltroMovimentacoesEstoque = {},
) {
  const { inventoryService } = useAppServices();
  const { user, establishment } = useAuthContext();
  const queryClient = useQueryClient();

  const userId = user?.id ?? null;
  const enabled = Boolean(userId && establishment);

  const allBalancesQuery = useQuery({
    queryKey: [INVENTORY_BALANCES_QUERY_KEY, userId, 'ALL'],
    queryFn: () => inventoryService.listarSaldos({ incluirInativos: true }),
    enabled,
  });

  const filteredBalancesQuery = useQuery({
    queryKey: [
      INVENTORY_BALANCES_QUERY_KEY,
      userId,
      filtroSaldos.busca ?? '',
      filtroSaldos.situacao ?? 'TODAS',
      filtroSaldos.categoriaId ?? 'TODAS',
      filtroSaldos.incluirInativos ?? true,
    ],
    queryFn: () => inventoryService.listarSaldos(filtroSaldos),
    enabled,
  });

  const summaryQuery = useQuery({
    queryKey: [INVENTORY_BALANCES_QUERY_KEY, userId, 'SUMMARY'],
    queryFn: () => inventoryService.obterResumoSituacao(),
    enabled,
  });

  const movementsQuery = useQuery({
    queryKey: [
      INVENTORY_MOVEMENTS_QUERY_KEY,
      userId,
      filtroMovimentacoes.busca ?? '',
      filtroMovimentacoes.produtoId ?? 'TODOS',
      filtroMovimentacoes.tipo ?? 'TODOS',
      filtroMovimentacoes.dataInicio ?? '',
      filtroMovimentacoes.dataFim ?? '',
    ],
    queryFn: () => inventoryService.listarMovimentacoes(filtroMovimentacoes),
    enabled,
  });

  const invalidateInventoryAndCatalog = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: [INVENTORY_BALANCES_QUERY_KEY, userId] }),
      queryClient.invalidateQueries({ queryKey: [INVENTORY_MOVEMENTS_QUERY_KEY, userId] }),
      queryClient.invalidateQueries({ queryKey: [PRODUCTS_QUERY_KEY, userId] }),
      queryClient.invalidateQueries({ queryKey: [DASHBOARD_STOCK_QUERY_KEY, userId] }),
    ]);
  };

  const registerMovementMutation = useMutation({
    mutationFn: (input: RegistrarMovimentacaoManualInput) =>
      inventoryService.registrarMovimentacaoManual(input),
    onSuccess: async (mov) => {
      await invalidateInventoryAndCatalog();
      const sinal = mov.quantidadeDelta > 0 ? `+${mov.quantidadeDelta}` : `${mov.quantidadeDelta}`;
      toast.success(
        `Movimentação registrada para "${mov.produtoNome}" (${sinal} ${mov.produtoUnidadeMedida}).`,
      );
    },
    onError: (error) => {
      toast.error(resolveErrorMessage(error, 'Não foi possível registrar a movimentação.'));
    },
  });

  const allBalances = allBalancesQuery.data ?? [];
  const activeProducts = allBalances.filter((p) => p.ativo);

  return {
    balances: filteredBalancesQuery.data ?? [],
    allBalances,
    activeProducts,
    summary: summaryQuery.data ?? {
      totalAtivos: 0,
      normais: 0,
      estoqueBaixo: 0,
      semEstoque: 0,
      inativos: 0,
      saldoSincronizado: true,
    },
    movements: movementsQuery.data ?? [],
    isLoadingBalances: filteredBalancesQuery.isLoading || allBalancesQuery.isLoading,
    isLoadingMovements: movementsQuery.isLoading,
    balancesError: filteredBalancesQuery.error
      ? resolveErrorMessage(filteredBalancesQuery.error, 'Falha ao carregar saldos do estoque.')
      : null,
    movementsError: movementsQuery.error
      ? resolveErrorMessage(movementsQuery.error, 'Falha ao carregar movimentações do estoque.')
      : null,
    refetchBalances: filteredBalancesQuery.refetch,
    refetchMovements: movementsQuery.refetch,
    registerMovement: registerMovementMutation.mutateAsync,
    isRegistering: registerMovementMutation.isPending,
    registerError: registerMovementMutation.error
      ? resolveErrorMessage(registerMovementMutation.error, 'Falha ao registrar movimentação.')
      : null,
    resetRegisterError: registerMovementMutation.reset,
  };
}
