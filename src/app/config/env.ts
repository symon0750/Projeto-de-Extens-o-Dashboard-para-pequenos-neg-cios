import { z } from 'zod';

const envSchema = z.object({
  VITE_SUPABASE_URL: z
    .string({ error: 'VITE_SUPABASE_URL não configurada.' })
    .trim()
    .url('VITE_SUPABASE_URL deve ser uma URL válida.')
    .refine(
      (val) => val !== 'https://seu-projeto.supabase.co',
      'VITE_SUPABASE_URL ainda está com o valor de exemplo.',
    ),
  VITE_SUPABASE_ANON_KEY: z
    .string({ error: 'VITE_SUPABASE_ANON_KEY não configurada.' })
    .trim()
    .min(20, 'VITE_SUPABASE_ANON_KEY inválida ou incompleta.')
    .refine(
      (val) => val !== 'sua-chave-publica-anon-ou-publishable',
      'VITE_SUPABASE_ANON_KEY ainda está com o valor de exemplo.',
    ),
});

export interface PublicSupabaseConfig {
  supabaseUrl: string;
  supabaseAnonKey: string;
}

export type EnvValidationResult =
  | {
      ok: true;
      config: PublicSupabaseConfig;
    }
  | {
      ok: false;
      errors: string[];
    };

export function validatePublicEnv(
  rawEnv: Record<string, string | boolean | undefined> = import.meta.env,
): EnvValidationResult {
  const parsed = envSchema.safeParse({
    VITE_SUPABASE_URL: rawEnv.VITE_SUPABASE_URL,
    VITE_SUPABASE_ANON_KEY: rawEnv.VITE_SUPABASE_ANON_KEY,
  });

  if (!parsed.success) {
    return {
      ok: false,
      errors: parsed.error.issues.map((issue) => issue.message),
    };
  }

  return {
    ok: true,
    config: {
      supabaseUrl: parsed.data.VITE_SUPABASE_URL,
      supabaseAnonKey: parsed.data.VITE_SUPABASE_ANON_KEY,
    },
  };
}
