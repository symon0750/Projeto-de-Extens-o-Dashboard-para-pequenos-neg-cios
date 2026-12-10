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
  INVENTORY_BALANCES_QUERY_KEY,
  INVENTORY_MOVEMENTS_QUERY_KEY,
} from '@/modules/inventory/controller/useInventoryController';
import { PRODUCTS_QUERY_KEY } from '@/modules/products/controller/useCategoriesController';
import type {
  CancelarVendaInput,
  FiltroVendasHistorico,
  RegistrarVendaManualInput,
} from '@/modules/sales/model/sales.types';
import { isAppError } from '@/shared/types/errors';
import { formatarMoedaBRL } from '@/shared/utils/format';

export const SALES_HISTORY_QUERY_KEY = 'sales-history';
export const SALE_DETAIL_QUERY_KEY = 'sale-detail';

function resolveErrorMessage(error: unknown, fallback: string): string {
  if (isAppError(error)) return error.message;
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}

export function useSalesController(
  filtro: FiltroVendasHistorico = {},
  selectedSaleId: string | null = null,
) {
  const { salesService } = useAppServices();
  const { user, establishment } = useAuthContext();
  const queryClient = useQueryClient();

  const userId = user?.id ?? null;
  const enabled = Boolean(userId && establishment);

  const salesQuery = useQuery({
    queryKey: [
      SALES_HISTORY_QUERY_KEY,
      userId,
      filtro.busca ?? '',
      filtro.dataInicio ?? '',
      filtro.dataFim ?? '',
      filtro.produtoId ?? 'TODOS',
      filtro.situacao ?? 'TODAS',
      filtro.origem ?? 'TODAS',
    ],
    queryFn: () => salesService.listarVendas(filtro),
    enabled,
  });

  const saleDetailQuery = useQuery({
    queryKey: [SALE_DETAIL_QUERY_KEY, userId, selectedSaleId],
    queryFn: () => salesService.obterDetalheVenda(selectedSaleId!),
    enabled: enabled && Boolean(selectedSaleId),
  });

  const invalidateSalesAndStock = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: [SALES_HISTORY_QUERY_KEY, userId] }),
      queryClient.invalidateQueries({ queryKey: [SALE_DETAIL_QUERY_KEY, userId] }),
      queryClient.invalidateQueries({ queryKey: [INVENTORY_BALANCES_QUERY_KEY, userId] }),
      queryClient.invalidateQueries({ queryKey: [INVENTORY_MOVEMENTS_QUERY_KEY, userId] }),
      queryClient.invalidateQueries({ queryKey: [PRODUCTS_QUERY_KEY, userId] }),
      queryClient.invalidateQueries({ queryKey: [DASHBOARD_SALES_QUERY_KEY, userId] }),
      queryClient.invalidateQueries({ queryKey: [DASHBOARD_STOCK_QUERY_KEY, userId] }),
      queryClient.invalidateQueries({ queryKey: [ANALYTICS_FILTER_OPTIONS_QUERY_KEY, userId] }),
      queryClient.invalidateQueries({ queryKey: [ANALYTICS_ANALYSIS_QUERY_KEY, userId] }),
    ]);
  };

  const registerSaleMutation = useMutation({
    mutationFn: (input: RegistrarVendaManualInput) => salesService.registrarVendaManual(input),
    onSuccess: async (venda) => {
      await invalidateSalesAndStock();
      if (venda.reaproveitadaIdempotencia) {
        toast.success(
          `Venda #${venda.id.slice(0, 8)} já havia sido confirmada (${formatarMoedaBRL(venda.valorTotal)}).`,
        );
      } else {
        toast.success(
          `Venda #${venda.id.slice(0, 8)} confirmada (${formatarMoedaBRL(venda.valorTotal)}).`,
        );
      }
    },
    onError: (error) => {
      toast.error(resolveErrorMessage(error, 'Não foi possível concluir a venda.'));
    },
  });

  const cancelSaleMutation = useMutation({
    mutationFn: (input: CancelarVendaInput) => salesService.cancelarVenda(input),
    onSuccess: async (venda) => {
      await invalidateSalesAndStock();
      toast.success(`Venda #${venda.id.slice(0, 8)} cancelada integralmente.`);
    },
    onError: (error) => {
      toast.error(resolveErrorMessage(error, 'Não foi possível cancelar a venda.'));
    },
  });

  const sales = salesQuery.data ?? [];
  const summary = salesService.calcularResumo(sales);

  return {
    sales,
    summary,
    saleDetail: saleDetailQuery.data ?? null,
    isLoadingSales: salesQuery.isLoading,
    isLoadingSaleDetail: saleDetailQuery.isLoading,
    salesError: salesQuery.error
      ? resolveErrorMessage(salesQuery.error, 'Falha ao consultar o histórico de vendas.')
      : null,
    saleDetailError: saleDetailQuery.error
      ? resolveErrorMessage(saleDetailQuery.error, 'Falha ao consultar os detalhes da venda.')
      : null,
    refetchSales: salesQuery.refetch,
    registerSale: registerSaleMutation.mutateAsync,
    isRegisteringSale: registerSaleMutation.isPending,
    registerSaleError: registerSaleMutation.error
      ? resolveErrorMessage(registerSaleMutation.error, 'Falha ao registrar a venda.')
      : null,
    resetRegisterSaleError: registerSaleMutation.reset,
    cancelSale: cancelSaleMutation.mutateAsync,
    isCancellingSale: cancelSaleMutation.isPending,
    cancelSaleError: cancelSaleMutation.error
      ? resolveErrorMessage(cancelSaleMutation.error, 'Falha ao cancelar a venda.')
      : null,
    resetCancelSaleError: cancelSaleMutation.reset,
  };
}
