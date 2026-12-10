import { useCallback, useState } from 'react';
import { useNavigate } from 'react-router';
import { useAuthContext } from '@/app/providers/AuthContext';
import { useAppServices } from '@/app/providers/ServiceContainerContext';
import type {
  ForgotPasswordInput,
  LoginInput,
  ResetPasswordInput,
  SignUpInput,
  SignUpOutcome,
} from '@/modules/auth/model/auth.types';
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

export function useAuthController() {
  const { authService } = useAppServices();
  const { status, user, clearSessionCache } = useAuthContext();
  const navigate = useNavigate();

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);

  const clearError = useCallback(() => {
    setErrorMessage(null);
    setErrorCode(null);
  }, []);

  const signIn = useCallback(
    async (input: LoginInput) => {
      setIsSubmitting(true);
      setErrorMessage(null);
      setErrorCode(null);
      try {
        await authService.signIn(input);
        navigate('/inicio', { replace: true });
      } catch (error) {
        setErrorCode(isAppError(error) ? error.code : 'UNKNOWN_ERROR');
        setErrorMessage(resolveErrorMessage(error, 'Não foi possível entrar na plataforma.'));
      } finally {
        setIsSubmitting(false);
      }
    },
    [authService, navigate],
  );

  const signUp = useCallback(
    async (input: SignUpInput): Promise<SignUpOutcome | null> => {
      setIsSubmitting(true);
      setErrorMessage(null);
      setErrorCode(null);
      try {
        const redirectTo = `${window.location.origin}/entrar`;
        const outcome = await authService.signUp(input, redirectTo);
        if (!outcome.requiresEmailConfirmation) {
          navigate('/onboarding', { replace: true });
        }
        return outcome;
      } catch (error) {
        setErrorCode(isAppError(error) ? error.code : 'UNKNOWN_ERROR');
        setErrorMessage(resolveErrorMessage(error, 'Não foi possível concluir o cadastro.'));
        return null;
      } finally {
        setIsSubmitting(false);
      }
    },
    [authService, navigate],
  );

  const resendConfirmationEmail = useCallback(
    async (email: string): Promise<boolean> => {
      setIsSubmitting(true);
      setErrorMessage(null);
      setErrorCode(null);
      try {
        const redirectTo = `${window.location.origin}/entrar`;
        await authService.resendConfirmationEmail(email, redirectTo);
        return true;
      } catch (error) {
        setErrorCode(isAppError(error) ? error.code : 'UNKNOWN_ERROR');
        setErrorMessage(
          resolveErrorMessage(error, 'Não foi possível reenviar o e-mail de confirmação.'),
        );
        return false;
      } finally {
        setIsSubmitting(false);
      }
    },
    [authService],
  );

  const requestPasswordReset = useCallback(
    async (input: ForgotPasswordInput): Promise<boolean> => {
      setIsSubmitting(true);
      setErrorMessage(null);
      setErrorCode(null);
      try {
        const redirectTo = `${window.location.origin}/redefinir-senha`;
        await authService.requestPasswordReset(input, redirectTo);
        return true;
      } catch (error) {
        setErrorCode(isAppError(error) ? error.code : 'UNKNOWN_ERROR');
        setErrorMessage(
          resolveErrorMessage(error, 'Não foi possível solicitar a recuperação de senha.'),
        );
        return false;
      } finally {
        setIsSubmitting(false);
      }
    },
    [authService],
  );

  const updatePassword = useCallback(
    async (input: ResetPasswordInput): Promise<boolean> => {
      setIsSubmitting(true);
      setErrorMessage(null);
      setErrorCode(null);
      try {
        await authService.updatePassword(input);
        navigate('/inicio', { replace: true });
        return true;
      } catch (error) {
        setErrorCode(isAppError(error) ? error.code : 'UNKNOWN_ERROR');
        setErrorMessage(resolveErrorMessage(error, 'Não foi possível redefinir a senha.'));
        return false;
      } finally {
        setIsSubmitting(false);
      }
    },
    [authService, navigate],
  );

  const signOut = useCallback(async () => {
    setIsSubmitting(true);
    setErrorMessage(null);
    setErrorCode(null);
    try {
      await authService.signOut();
      clearSessionCache();
      navigate('/entrar', { replace: true });
    } catch (error) {
      setErrorCode(isAppError(error) ? error.code : 'UNKNOWN_ERROR');
      setErrorMessage(resolveErrorMessage(error, 'Não foi possível encerrar a sessão.'));
    } finally {
      setIsSubmitting(false);
    }
  }, [authService, clearSessionCache, navigate]);

  return {
    status,
    user,
    isSubmitting,
    errorMessage,
    errorCode,
    clearError,
    signIn,
    signUp,
    resendConfirmationEmail,
    requestPasswordReset,
    updatePassword,
    signOut,
  };
}
