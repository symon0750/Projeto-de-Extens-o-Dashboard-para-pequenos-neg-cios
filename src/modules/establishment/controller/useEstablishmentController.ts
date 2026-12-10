import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { ESTABLISHMENT_CONTEXT_QUERY_KEY, useAuthContext } from '@/app/providers/AuthContext';
import { useAppServices } from '@/app/providers/ServiceContainerContext';
import {
  ANALYTICS_ANALYSIS_QUERY_KEY,
  ANALYTICS_FILTER_OPTIONS_QUERY_KEY,
} from '@/modules/analytics/controller/useAnalyticsController';
import { DASHBOARD_SALES_QUERY_KEY } from '@/modules/dashboard/controller/useDashboardController';
import type {
  AtualizarEstabelecimentoInput,
  ConfigurarFuncionamentoInput,
  OnboardingEstabelecimentoInput,
} from '@/modules/establishment/model/establishment.types';
import { isAppError } from '@/shared/types/errors';

function resolveErrorMessage(error: unknown, fallback: string): string {
  if (isAppError(error)) {
    return error.message;
  }
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallback;
}

export function useEstablishmentController() {
  const { establishmentService } = useAppServices();
  const {
    user,
    establishmentContext,
    establishment,
    isEstablishmentLoading,
    establishmentError,
    refetchEstablishment,
  } = useAuthContext();
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const invalidateEstablishment = async () => {
    await Promise.all([
      queryClient.invalidateQueries({
        queryKey: [ESTABLISHMENT_CONTEXT_QUERY_KEY, user?.id ?? null],
      }),
      queryClient.invalidateQueries({
        queryKey: [DASHBOARD_SALES_QUERY_KEY, user?.id ?? null],
      }),
      queryClient.invalidateQueries({
        queryKey: [ANALYTICS_FILTER_OPTIONS_QUERY_KEY, user?.id ?? null],
      }),
      queryClient.invalidateQueries({
        queryKey: [ANALYTICS_ANALYSIS_QUERY_KEY, user?.id ?? null],
      }),
    ]);
  };

  const onboardingMutation = useMutation({
    mutationFn: (input: OnboardingEstabelecimentoInput) =>
      establishmentService.concluirOnboarding(input),
    onSuccess: async () => {
      await invalidateEstablishment();
      toast.success('Estabelecimento configurado com sucesso.');
      navigate('/inicio', { replace: true });
    },
    onError: (error) => {
      toast.error(resolveErrorMessage(error, 'Não foi possível concluir a configuração inicial.'));
    },
  });

  const updateBasicInfoMutation = useMutation({
    mutationFn: (input: AtualizarEstabelecimentoInput) =>
      establishmentService.atualizarDadosBasicos(input),
    onSuccess: async () => {
      await invalidateEstablishment();
      toast.success('Dados do estabelecimento atualizados.');
    },
    onError: (error) => {
      toast.error(resolveErrorMessage(error, 'Não foi possível atualizar o estabelecimento.'));
    },
  });

  const configureScheduleMutation = useMutation({
    mutationFn: (input: ConfigurarFuncionamentoInput) =>
      establishmentService.configurarFuncionamento(input),
    onSuccess: async () => {
      await invalidateEstablishment();
      toast.success('Programação de funcionamento salva preservando o histórico anterior.');
    },
    onError: (error) => {
      toast.error(resolveErrorMessage(error, 'Não foi possível salvar os dias de funcionamento.'));
    },
  });

  const updateManualCoverageMutation = useMutation({
    mutationFn: (coberturaISO: string | null) =>
      establishmentService.atualizarCoberturaManual(coberturaISO),
    onSuccess: async () => {
      await invalidateEstablishment();
      toast.success('Data de cobertura manual atualizada.');
    },
    onError: (error) => {
      toast.error(resolveErrorMessage(error, 'Não foi possível atualizar a cobertura manual.'));
    },
  });

  return {
    establishmentContext,
    establishment,
    isEstablishmentLoading,
    establishmentError,
    refetchEstablishment,
    completeOnboarding: onboardingMutation.mutateAsync,
    isOnboardingPending: onboardingMutation.isPending,
    onboardingError: onboardingMutation.error
      ? resolveErrorMessage(onboardingMutation.error, 'Falha no onboarding.')
      : null,
    updateBasicInfo: updateBasicInfoMutation.mutateAsync,
    isUpdatingBasicInfo: updateBasicInfoMutation.isPending,
    basicInfoError: updateBasicInfoMutation.error
      ? resolveErrorMessage(updateBasicInfoMutation.error, 'Falha ao atualizar dados.')
      : null,
    configureSchedule: configureScheduleMutation.mutateAsync,
    isConfiguringSchedule: configureScheduleMutation.isPending,
    scheduleError: configureScheduleMutation.error
      ? resolveErrorMessage(configureScheduleMutation.error, 'Falha ao salvar programação.')
      : null,
    updateManualCoverage: updateManualCoverageMutation.mutateAsync,
    isUpdatingCoverage: updateManualCoverageMutation.isPending,
    coverageError: updateManualCoverageMutation.error
      ? resolveErrorMessage(updateManualCoverageMutation.error, 'Falha ao atualizar cobertura.')
      : null,
  };
}
