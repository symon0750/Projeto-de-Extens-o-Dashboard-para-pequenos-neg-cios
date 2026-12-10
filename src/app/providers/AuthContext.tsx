import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { useAppServices } from '@/app/providers/ServiceContainerContext';
import type { AuthSessionState, AuthStatus, AuthUser } from '@/modules/auth/model/auth.types';
import type {
  Estabelecimento,
  EstabelecimentoContexto,
} from '@/modules/establishment/model/establishment.types';

export const ESTABLISHMENT_CONTEXT_QUERY_KEY = 'establishment-context';

export interface AuthEstablishmentContextValue {
  status: AuthStatus;
  user: AuthUser | null;
  establishmentContext: EstabelecimentoContexto | null;
  establishment: Estabelecimento | null;
  isEstablishmentLoading: boolean;
  establishmentError: Error | null;
  refetchEstablishment: () => Promise<void>;
  clearSessionCache: () => void;
}

const AuthContext = createContext<AuthEstablishmentContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const { authService, establishmentService } = useAppServices();
  const queryClient = useQueryClient();

  const [sessionState, setSessionState] = useState<AuthSessionState>({
    status: 'loading',
    user: null,
  });

  useEffect(() => {
    let active = true;

    void authService
      .getSessionState()
      .then((initialState) => {
        if (active) {
          setSessionState(initialState);
        }
      })
      .catch(() => {
        if (active) {
          setSessionState({ status: 'unauthenticated', user: null });
        }
      });

    const unsubscribe = authService.subscribeToAuthState((nextState) => {
      if (!active) return;
      setSessionState(nextState);
      if (nextState.status === 'unauthenticated') {
        queryClient.removeQueries({ queryKey: [ESTABLISHMENT_CONTEXT_QUERY_KEY] });
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [authService, queryClient]);

  const userId = sessionState.user?.id ?? null;
  const shouldLoadEstablishment = sessionState.status === 'authenticated' && userId !== null;

  const establishmentQuery = useQuery<EstabelecimentoContexto | null, Error>({
    queryKey: [ESTABLISHMENT_CONTEXT_QUERY_KEY, userId],
    queryFn: () => establishmentService.obterContextoCompleto(),
    enabled: shouldLoadEstablishment,
    staleTime: 60_000,
    retry: 1,
  });

  const refetchEstablishment = useCallback(async () => {
    await establishmentQuery.refetch();
  }, [establishmentQuery]);

  const clearSessionCache = useCallback(() => {
    queryClient.clear();
  }, [queryClient]);

  const value = useMemo<AuthEstablishmentContextValue>(() => {
    const contextData = establishmentQuery.data ?? null;
    return {
      status: sessionState.status,
      user: sessionState.user,
      establishmentContext: contextData,
      establishment: contextData?.estabelecimento ?? null,
      isEstablishmentLoading: shouldLoadEstablishment && establishmentQuery.isPending,
      establishmentError: establishmentQuery.error ?? null,
      refetchEstablishment,
      clearSessionCache,
    };
  }, [
    sessionState.status,
    sessionState.user,
    establishmentQuery.data,
    establishmentQuery.isPending,
    establishmentQuery.error,
    shouldLoadEstablishment,
    refetchEstablishment,
    clearSessionCache,
  ]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuthContext(): AuthEstablishmentContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuthContext deve ser utilizado dentro de AuthProvider.');
  }
  return ctx;
}
