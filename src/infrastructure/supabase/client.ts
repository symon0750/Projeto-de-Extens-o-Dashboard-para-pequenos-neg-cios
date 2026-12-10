import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { validatePublicEnv } from '@/app/config/env';
import { AppError } from '@/shared/types/errors';

let cachedClient: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient {
  if (cachedClient) {
    return cachedClient;
  }

  const envResult = validatePublicEnv();
  if (!envResult.ok) {
    throw new AppError('CONFIG_ERROR', envResult.errors.join(' '));
  }

  cachedClient = createClient(envResult.config.supabaseUrl, envResult.config.supabaseAnonKey, {
    auth: {
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: true,
    },
  });

  return cachedClient;
}
