import { describe, expect, it, vi } from 'vitest';
import type { AuthSessionState, AuthUser, SignUpOutcome } from '@/modules/auth/model/auth.types';
import type { IAuthRepository } from '@/modules/auth/service/auth.repository';
import { AuthService } from '@/modules/auth/service/auth.service';
import { AppError } from '@/shared/types/errors';

function createMockAuthRepository(overrides: Partial<IAuthRepository> = {}): IAuthRepository {
  const defaultUser: AuthUser = {
    id: 'user-1',
    email: 'comerciante@exemplo.com',
    emailConfirmedAt: '2026-01-01T10:00:00Z',
  };

  return {
    getSessionState: vi.fn<() => Promise<AuthSessionState>>().mockResolvedValue({
      status: 'unauthenticated',
      user: null,
    }),
    onAuthStateChange: vi.fn().mockReturnValue(() => undefined),
    signInWithPassword: vi.fn().mockResolvedValue(defaultUser),
    signUpWithPassword: vi
      .fn<() => Promise<SignUpOutcome>>()
      .mockResolvedValue({ user: defaultUser, requiresEmailConfirmation: true }),
    resendConfirmationEmail: vi.fn().mockResolvedValue(undefined),
    signOut: vi.fn().mockResolvedValue(undefined),
    requestPasswordReset: vi.fn().mockResolvedValue(undefined),
    updatePassword: vi.fn().mockResolvedValue(defaultUser),
    ...overrides,
  };
}

describe('AuthService', () => {
  it('valida formato de e-mail e senha no login sem chamar o repositório em caso inválido', async () => {
    const repo = createMockAuthRepository();
    const service = new AuthService(repo);

    await expect(service.signIn({ email: 'invalido', password: '123' })).rejects.toMatchObject({
      code: 'VALIDATION_ERROR',
    });
    expect(repo.signInWithPassword).not.toHaveBeenCalled();
  });

  it('normaliza e-mail para minúsculas no cadastro e exige confirmação de senha igual', async () => {
    const repo = createMockAuthRepository();
    const service = new AuthService(repo);

    await expect(
      service.signUp(
        {
          email: 'Comerciante@Exemplo.com',
          password: 'SenhaForte123',
          confirmPassword: 'Outra',
        },
        'http://localhost:3000/entrar',
      ),
    ).rejects.toThrow(AppError);

    const outcome = await service.signUp(
      {
        email: '  Comerciante@Exemplo.com ',
        password: 'SenhaForte123',
        confirmPassword: 'SenhaForte123',
      },
      'http://localhost:3000/entrar',
    );

    expect(outcome.requiresEmailConfirmation).toBe(true);
    expect(repo.signUpWithPassword).toHaveBeenCalledWith(
      'comerciante@exemplo.com',
      'SenhaForte123',
      'http://localhost:3000/entrar',
    );
  });

  it('encaminha recuperação de senha apenas com e-mail válido', async () => {
    const repo = createMockAuthRepository();
    const service = new AuthService(repo);

    await expect(
      service.requestPasswordReset(
        { email: 'nao-e-email' },
        'http://localhost:3000/redefinir-senha',
      ),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });

    await service.requestPasswordReset(
      { email: 'Dono@Loja.com' },
      'http://localhost:3000/redefinir-senha',
    );
    expect(repo.requestPasswordReset).toHaveBeenCalledWith(
      'dono@loja.com',
      'http://localhost:3000/redefinir-senha',
    );
  });
});
