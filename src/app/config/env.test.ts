import { describe, expect, it } from 'vitest';
import { validatePublicEnv } from '@/app/config/env';

describe('validatePublicEnv', () => {
  it('rejeita configuração ausente', () => {
    const res = validatePublicEnv({});
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.errors.length).toBeGreaterThanOrEqual(2);
    }
  });

  it('rejeita valores de exemplo do .env.example', () => {
    const res = validatePublicEnv({
      VITE_SUPABASE_URL: 'https://seu-projeto.supabase.co',
      VITE_SUPABASE_ANON_KEY: 'sua-chave-publica-anon-ou-publishable',
    });
    expect(res.ok).toBe(false);
  });

  it('aceita URL válida e chave pública anon/publishable válida', () => {
    const res = validatePublicEnv({
      VITE_SUPABASE_URL: 'https://exemplo-real.supabase.co',
      VITE_SUPABASE_ANON_KEY: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.exemplo-publico',
    });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.config.supabaseUrl).toBe('https://exemplo-real.supabase.co');
    }
  });
});
