import { Navigate, Outlet } from 'react-router';
import { useAuthContext } from '@/app/providers/AuthContext';
import { Button } from '@/shared/components/ui/button';

function FullScreenLoadingState({ message }: { message: string }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="flex flex-col items-center gap-3 text-center">
        <div
          className="h-8 w-8 animate-spin rounded-full border-2 border-border border-t-primary"
          aria-hidden="true"
        />
        <p className="text-sm font-medium text-muted-foreground">{message}</p>
      </div>
    </div>
  );
}

export function PublicOnlyRoute() {
  const { status, establishment, isEstablishmentLoading } = useAuthContext();

  if (status === 'loading') {
    return <FullScreenLoadingState message="Verificando sessão..." />;
  }

  if (status === 'password_recovery') {
    return <Navigate to="/redefinir-senha" replace />;
  }

  if (status === 'authenticated') {
    if (isEstablishmentLoading) {
      return <FullScreenLoadingState message="Carregando contexto do estabelecimento..." />;
    }
    return <Navigate to={establishment ? '/inicio' : '/onboarding'} replace />;
  }

  return <Outlet />;
}

export function OnboardingRoute() {
  const {
    status,
    establishment,
    isEstablishmentLoading,
    establishmentError,
    refetchEstablishment,
  } = useAuthContext();

  if (status === 'loading') {
    return <FullScreenLoadingState message="Verificando sessão..." />;
  }

  if (status === 'unauthenticated') {
    return <Navigate to="/entrar" replace />;
  }

  if (status === 'password_recovery') {
    return <Navigate to="/redefinir-senha" replace />;
  }

  if (isEstablishmentLoading) {
    return <FullScreenLoadingState message="Verificando cadastro do estabelecimento..." />;
  }

  if (establishmentError) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background px-4">
        <div className="max-w-md rounded-lg border border-border bg-card p-6 text-center">
          <h1 className="text-lg font-semibold text-foreground">
            Não foi possível verificar seu estabelecimento
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">{establishmentError.message}</p>
          <Button className="mt-4" onClick={() => void refetchEstablishment()}>
            Tentar novamente
          </Button>
        </div>
      </div>
    );
  }

  if (establishment) {
    return <Navigate to="/inicio" replace />;
  }

  return <Outlet />;
}

export function EstablishmentReadyRoute() {
  const {
    status,
    establishment,
    isEstablishmentLoading,
    establishmentError,
    refetchEstablishment,
  } = useAuthContext();

  if (status === 'loading') {
    return <FullScreenLoadingState message="Verificando sessão..." />;
  }

  if (status === 'unauthenticated') {
    return <Navigate to="/entrar" replace />;
  }

  if (status === 'password_recovery') {
    return <Navigate to="/redefinir-senha" replace />;
  }

  if (isEstablishmentLoading) {
    return <FullScreenLoadingState message="Carregando dados do estabelecimento..." />;
  }

  if (establishmentError) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background px-4">
        <div className="max-w-md rounded-lg border border-border bg-card p-6 text-center">
          <h1 className="text-lg font-semibold text-foreground">
            Falha ao carregar contexto do estabelecimento
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">{establishmentError.message}</p>
          <Button className="mt-4" onClick={() => void refetchEstablishment()}>
            Tentar novamente
          </Button>
        </div>
      </div>
    );
  }

  if (!establishment) {
    return <Navigate to="/onboarding" replace />;
  }

  return <Outlet />;
}
