import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { createNoCacheFetch } from '../utils/freshCatalog';

export const COMICS_BUCKET = 'comics';

const rawUrl = (import.meta.env.VITE_SUPABASE_URL ?? '').trim();
const rawAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY ?? '').trim();

export const supabaseUrl: string = rawUrl;
export const supabaseAnonKey: string = rawAnonKey;

function isValidHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export const isSupabaseConfigured: boolean =
  isValidHttpUrl(rawUrl) && rawAnonKey.length > 0;

let cachedClient: SupabaseClient | null = null;

/**
 * Returns the singleton Supabase client when VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY
 * are configured, or null otherwise.
 * Forces `cache: 'no-store'` on all REST requests so iPad/iOS PWAs never show stale catalog data.
 */
export function getSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseConfigured) return null;
  if (!cachedClient) {
    cachedClient = createClient(rawUrl, rawAnonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
      global: {
        fetch: createNoCacheFetch(),
      },
    });
  }
  return cachedClient;
}

export function requireSupabaseClient(): SupabaseClient {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error(
      'Supabase não configurado. Defina VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY nas variáveis de ambiente.'
    );
  }
  return client;
}
