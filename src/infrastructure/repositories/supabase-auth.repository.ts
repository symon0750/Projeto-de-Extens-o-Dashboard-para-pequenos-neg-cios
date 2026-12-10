import type { AuthError, Session, SupabaseClient, User } from '@supabase/supabase-js';
import type { AuthSessionState, AuthUser, SignUpOutcome } from '@/modules/auth/model/auth.types';
import type {
  AuthStateChangeCallback,
  IAuthRepository,
} from '@/modules/auth/service/auth.repository';
import { AppError } from '@/shared/types/errors';

function mapUser(user: User): AuthUser {
  return {
    id: user.id,
    email: user.email ?? '',
    emailConfirmedAt: user.email_confirmed_at ?? null,
  };
}

function mapSupabaseAuthError(error: AuthError): AppError {
  const msg = error.message.toLowerCase();

  if (msg.includes('invalid login credentials')) {
    return new AppError(
      'INVALID_CREDENTIALS',
      'E-mail ou senha incorretos. Verifique os dados informados.',
      error,
    );
  }
  if (msg.includes('email not confirmed')) {
    return new AppError(
      'EMAIL_NOT_CONFIRMED',
      'Seu e-mail ainda não foi confirmado. Verifique sua caixa de entrada ou solicite um novo link.',
      error,
    );
  }
  if (msg.includes('user already registered') || msg.includes('already been registered')) {
    return new AppError(
      'EMAIL_ALREADY_REGISTERED',
      'Já existe uma conta vinculada a este e-mail. Tente entrar ou recuperar sua senha.',
      error,
    );
  }
  if (msg.includes('password') && (msg.includes('weak') || msg.includes('at least'))) {
    return new AppError(
      'WEAK_PASSWORD',
      'A senha não atende aos requisitos mínimos de segurança.',
      error,
    );
  }
  if (error.status === 429 || msg.includes('rate limit') || msg.includes('too many requests')) {
    return new AppError(
      'RATE_LIMITED',
      'Muitas tentativas em sequência. Aguarde alguns instantes antes de tentar novamente.',
      error,
    );
  }
  if (msg.includes('fetch') || msg.includes('network') || error.status === 0) {
    return new AppError(
      'NETWORK_ERROR',
      'Não foi possível conectar ao serviço de autenticação. Verifique sua conexão.',
      error,
    );
  }

  return new AppError(
    'UNKNOWN_ERROR',
    'Não foi possível concluir a operação de autenticação.',
    error,
  );
}

export class SupabaseAuthRepository implements IAuthRepository {
  constructor(private readonly client: SupabaseClient) {}

  private mapSession(session: Session | null, event?: string): AuthSessionState {
    if (!session?.user) {
      return {
        status: 'unauthenticated',
        user: null,
      };
    }

    if (event === 'PASSWORD_RECOVERY') {
      return {
        status: 'password_recovery',
        user: mapUser(session.user),
      };
    }

    return {
      status: 'authenticated',
      user: mapUser(session.user),
    };
  }

  async getSessionState(): Promise<AuthSessionState> {
    const { data, error } = await this.client.auth.getSession();
    if (error) {
      throw mapSupabaseAuthError(error);
    }
    return this.mapSession(data.session);
  }

  onAuthStateChange(callback: AuthStateChangeCallback): () => void {
    const {
      data: { subscription },
    } = this.client.auth.onAuthStateChange((event, session) => {
      callback(this.mapSession(session, event));
    });

    return () => {
      subscription.unsubscribe();
    };
  }

  async signInWithPassword(email: string, password: string): Promise<AuthUser> {
    const { data, error } = await this.client.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      throw mapSupabaseAuthError(error);
    }

    if (!data.user) {
      throw new AppError('UNKNOWN_ERROR', 'Sessão de usuário não retornada após autenticação.');
    }

    return mapUser(data.user);
  }

  async signUpWithPassword(
    email: string,
    password: string,
    emailRedirectTo: string,
  ): Promise<SignUpOutcome> {
    const { data, error } = await this.client.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo,
      },
    });

    if (error) {
      throw mapSupabaseAuthError(error);
    }

    // No Supabase, quando a confirmação de e-mail está ativa e o e-mail já existe,
    // identities pode vir vazio sem gerar erro explícito para evitar enumeração.
    if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      throw new AppError(
        'EMAIL_ALREADY_REGISTERED',
        'Já existe uma conta vinculada a este e-mail. Tente entrar ou recuperar sua senha.',
      );
    }

    return {
      user: data.user ? mapUser(data.user) : null,
      requiresEmailConfirmation: !data.session,
    };
  }

  async resendConfirmationEmail(email: string, emailRedirectTo: string): Promise<void> {
    const { error } = await this.client.auth.resend({
      type: 'signup',
      email,
      options: {
        emailRedirectTo,
      },
    });

    if (error) {
      throw mapSupabaseAuthError(error);
    }
  }

  async signOut(): Promise<void> {
    const { error } = await this.client.auth.signOut();
    if (error) {
      throw mapSupabaseAuthError(error);
    }
  }

  async requestPasswordReset(email: string, redirectTo: string): Promise<void> {
    const { error } = await this.client.auth.resetPasswordForEmail(email, {
      redirectTo,
    });

    if (error) {
      const mapped = mapSupabaseAuthError(error);
      // Nunca revelar se um endereço possui ou não conta cadastrada
      if (mapped.code === 'RATE_LIMITED' || mapped.code === 'NETWORK_ERROR') {
        throw mapped;
      }
    }
  }

  async updatePassword(newPassword: string): Promise<AuthUser> {
    const { data, error } = await this.client.auth.updateUser({
      password: newPassword,
    });

    if (error) {
      throw mapSupabaseAuthError(error);
    }

    if (!data.user) {
      throw new AppError('UNKNOWN_ERROR', 'Não foi possível atualizar a senha.');
    }

    return mapUser(data.user);
  }
}
