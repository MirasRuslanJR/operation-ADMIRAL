import { createClient, type SupabaseClient } from '@supabase/supabase-js';

// Во фронтенде допустим ТОЛЬКО publishable (anon) ключ. Доступ к данным
// ограничивают RLS-политики в базе. Secret / service_role ключ сюда попадать не должен.

const url = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim();
const key = ((import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined) ?? (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined))?.trim();

function isSecretKey(k: string): boolean {
  if (k.startsWith('sb_secret_')) return true;
  // Старый формат ключей — JWT. Проверяем роль внутри.
  const parts = k.split('.');
  if (parts.length === 3) {
    try {
      const payload = JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/')));
      return payload?.role === 'service_role';
    } catch {
      return false;
    }
  }
  return false;
}

export const configError: string | null =
  url && key && isSecretKey(key)
    ? 'В VITE_SUPABASE_PUBLISHABLE_KEY указан секретный ключ (secret / service_role). Его нельзя использовать во фронтенде — замените на publishable key.'
    : null;

/** Облачный режим включён, если заданы URL и publishable-ключ */
export const cloudEnabled = !!(url && key) && !configError;

export const supabase: SupabaseClient | null = cloudEnabled
  ? createClient(url!, key!, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        flowType: 'pkce',
        storageKey: 'admiral-auth',
      },
      realtime: { params: { eventsPerSecond: 20 } },
    })
  : null;

export const siteUrl = () => `${window.location.origin}${window.location.pathname}`;
