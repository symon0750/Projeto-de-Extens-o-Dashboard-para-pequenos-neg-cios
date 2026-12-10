import type { AuthSessionState, AuthUser, SignUpOutcome } from '@/modules/auth/model/auth.types';

export type AuthStateChangeCallback = (state: AuthSessionState) => void;

export interface IAuthRepository {
  getSessionState(): Promise<AuthSessionState>;
  onAuthStateChange(callback: AuthStateChangeCallback): () => void;
  signInWithPassword(email: string, password: string): Promise<AuthUser>;
  signUpWithPassword(
    email: string,
    password: string,
    emailRedirectTo: string,
  ): Promise<SignUpOutcome>;
  resendConfirmationEmail(email: string, emailRedirectTo: string): Promise<void>;
  signOut(): Promise<void>;
  requestPasswordReset(email: string, redirectTo: string): Promise<void>;
  updatePassword(newPassword: string): Promise<AuthUser>;
}
