import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAppServices } from '@/app/providers/ServiceContainerContext';
import {
  ANALYTICS_ANALYSIS_QUERY_KEY,
  ANALYTICS_FILTER_OPTIONS_QUERY_KEY,
} from '@/modules/analytics/controller/useAnalyticsController';
import {
  DASHBOARD_SALES_QUERY_KEY,
  DASHBOARD_STOCK_QUERY_KEY,
} from '@/modules/dashboard/controller/useDashboardController';
import type {
  LoteImportacao,
  PeriodoVendasHistoricasInput,
  PreviaImportacao,
  TipoDadosImportacao,
} from '@/modules/imports-exports/model/import-export.types';
import type { ArquivoEntradaPlanilha } from '@/modules/imports-exports/service/import-export.service';

export function dispararDownloadArquivo(blob: Blob, nomeArquivo: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = nomeArquivo;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function useImportExportController() {
  const { importExportService } = useAppServices();
  const queryClient = useQueryClient();

  const lotesQuery = useQuery<LoteImportacao[]>({
    queryKey: ['import-export', 'lotes'],
    queryFn: () => importExportService.listarLotes(),
  });

  const previewMutation = useMutation({
    mutationFn: (params: {
      arquivo: ArquivoEntradaPlanilha;
      tipoEsperado: TipoDadosImportacao;
      periodoVendas?: Partial<PeriodoVendasHistoricasInput>;
    }) => importExportService.previsualizarArquivo(params),
  });

  const confirmMutation = useMutation({
    mutationFn: (previa: PreviaImportacao) => importExportService.confirmarImportacao(previa),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['import-export'] }),
        queryClient.invalidateQueries({ queryKey: ['categories'] }),
        queryClient.invalidateQueries({ queryKey: ['products'] }),
        queryClient.invalidateQueries({ queryKey: ['inventory'] }),
        queryClient.invalidateQueries({ queryKey: ['sales'] }),
        queryClient.invalidateQueries({ queryKey: [DASHBOARD_SALES_QUERY_KEY] }),
        queryClient.invalidateQueries({ queryKey: [DASHBOARD_STOCK_QUERY_KEY] }),
        queryClient.invalidateQueries({ queryKey: [ANALYTICS_FILTER_OPTIONS_QUERY_KEY] }),
        queryClient.invalidateQueries({ queryKey: [ANALYTICS_ANALYSIS_QUERY_KEY] }),
      ]);
    },
  });

  const exportMutation = useMutation({
    mutationFn: async (tipo: TipoDadosImportacao) => {
      const resultado = await importExportService.exportarDadosEstruturados(tipo);
      dispararDownloadArquivo(resultado.blob, resultado.nomeArquivo);
      return resultado;
    },
  });

  const baixarModeloOficial = (tipo: TipoDadosImportacao) => {
    const { blob, nomeArquivo } = importExportService.gerarModeloOficial(tipo);
    dispararDownloadArquivo(blob, nomeArquivo);
    return nomeArquivo;
  };

  return {
    lotes: lotesQuery.data ?? [],
    isLoadingLotes: lotesQuery.isLoading,
    lotesError: lotesQuery.error,
    baixarModeloOficial,
    previsualizarArquivo: previewMutation.mutateAsync,
    isPreviewing: previewMutation.isPending,
    confirmarImportacao: confirmMutation.mutateAsync,
    isConfirming: confirmMutation.isPending,
    exportarDadosEstruturados: exportMutation.mutateAsync,
    isExporting: exportMutation.isPending,
  };
}
