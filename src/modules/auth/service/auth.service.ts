import {
  type AuthSessionState,
  type AuthUser,
  type ForgotPasswordInput,
  forgotPasswordInputSchema,
  type LoginInput,
  loginInputSchema,
  type ResetPasswordInput,
  resetPasswordInputSchema,
  type SignUpInput,
  signUpInputSchema,
  type SignUpOutcome,
} from '@/modules/auth/model/auth.types';
import type {
  AuthStateChangeCallback,
  IAuthRepository,
} from '@/modules/auth/service/auth.repository';
import { AppError } from '@/shared/types/errors';

export class AuthService {
  constructor(private readonly authRepository: IAuthRepository) {}

  async getSessionState(): Promise<AuthSessionState> {
    return this.authRepository.getSessionState();
  }

  subscribeToAuthState(callback: AuthStateChangeCallback): () => void {
    return this.authRepository.onAuthStateChange(callback);
  }

  async signIn(input: LoginInput): Promise<AuthUser> {
    const parsed = loginInputSchema.safeParse(input);
    if (!parsed.success) {
      throw new AppError('VALIDATION_ERROR', parsed.error.issues[0]?.message ?? 'Dados inválidos.');
    }

    return this.authRepository.signInWithPassword(
      parsed.data.email.toLowerCase(),
      parsed.data.password,
    );
  }

  async signUp(input: SignUpInput, emailRedirectTo: string): Promise<SignUpOutcome> {
    const parsed = signUpInputSchema.safeParse(input);
    if (!parsed.success) {
      throw new AppError('VALIDATION_ERROR', parsed.error.issues[0]?.message ?? 'Dados inválidos.');
    }

    return this.authRepository.signUpWithPassword(
      parsed.data.email.toLowerCase(),
      parsed.data.password,
      emailRedirectTo,
    );
  }

  async resendConfirmationEmail(email: string, emailRedirectTo: string): Promise<void> {
    const parsed = forgotPasswordInputSchema.safeParse({ email });
    if (!parsed.success) {
      throw new AppError('VALIDATION_ERROR', parsed.error.issues[0]?.message ?? 'E-mail inválido.');
    }

    await this.authRepository.resendConfirmationEmail(
      parsed.data.email.toLowerCase(),
      emailRedirectTo,
    );
  }

  async signOut(): Promise<void> {
    await this.authRepository.signOut();
  }

  async requestPasswordReset(input: ForgotPasswordInput, redirectTo: string): Promise<void> {
    const parsed = forgotPasswordInputSchema.safeParse(input);
    if (!parsed.success) {
      throw new AppError('VALIDATION_ERROR', parsed.error.issues[0]?.message ?? 'E-mail inválido.');
    }

    // Regra de negócio 7: não revelar se o e-mail está cadastrado ou não.
    // Erros de usuário inexistente são silenciados no repositório, preservando apenas falhas de rede/limite.
    await this.authRepository.requestPasswordReset(parsed.data.email.toLowerCase(), redirectTo);
  }

  async updatePassword(input: ResetPasswordInput): Promise<AuthUser> {
    const parsed = resetPasswordInputSchema.safeParse(input);
    if (!parsed.success) {
      throw new AppError('VALIDATION_ERROR', parsed.error.issues[0]?.message ?? 'Senha inválida.');
    }

    return this.authRepository.updatePassword(parsed.data.password);
  }
}
