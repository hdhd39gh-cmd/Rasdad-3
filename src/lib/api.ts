// استدعاء Edge Functions مع إعادة محاولة آمنة عند انقطاع الشبكة (لعمليات القراءة/idempotent فقط)
import { supabase } from './supabase';
import { env } from './env';
import { AppError, isNetworkError } from './errors';

async function sleep(ms: number) {
  await new Promise((r) => setTimeout(r, ms));
}

export async function callFunction<T = unknown>(name: string, body?: unknown, opts: { method?: 'GET' | 'POST'; query?: Record<string, string>; retries?: number; auth?: boolean } = {}): Promise<T> {
  const method = opts.method ?? 'POST';
  const retries = opts.retries ?? (method === 'GET' ? 2 : 0);
  const url = new URL(`${env.supabaseUrl}/functions/v1/${name}`);
  Object.entries(opts.query ?? {}).forEach(([k, v]) => url.searchParams.set(k, v));
  const headers: Record<string, string> = { apikey: env.supabaseAnonKey, 'Content-Type': 'application/json' };
  if (opts.auth !== false) {
    const { data } = await supabase.auth.getSession();
    headers.Authorization = `Bearer ${data.session?.access_token ?? env.supabaseAnonKey}`;
  } else {
    headers.Authorization = `Bearer ${env.supabaseAnonKey}`;
  }
  for (let attempt = 0; ; attempt++) {
    try {
      const res = await fetch(url, { method, headers, body: method === 'POST' ? JSON.stringify(body ?? {}) : undefined });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new AppError(json.error ?? 'تعذر إكمال العملية', json.code, res.status);
      return json as T;
    } catch (e) {
      if (attempt < retries && isNetworkError(e)) {
        await sleep(600 * 2 ** attempt);
        continue;
      }
      throw e;
    }
  }
}
