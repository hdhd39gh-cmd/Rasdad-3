// استدعاء العمليات الحساسة (Supabase Edge Functions افتراضيًا، أو خادم Node عند VITE_API_BASE=/api)
// مع إعادة محاولة آمنة عند انقطاع الشبكة (للقراءة فقط)
import { supabase } from './supabase';
import { env } from './env';
import { AppError, isNetworkError } from './errors';

const API_BASE = (import.meta.env.VITE_API_BASE as string | undefined) || `${env.supabaseUrl}/functions/v1`;

async function sleep(ms: number) {
  await new Promise((r) => setTimeout(r, ms));
}

export async function callFunction<T = unknown>(name: string, body?: unknown, opts: { method?: 'GET' | 'POST'; query?: Record<string, string>; retries?: number; auth?: boolean } = {}): Promise<T> {
  const method = opts.method ?? 'POST';
  const retries = opts.retries ?? (method === 'GET' ? 2 : 0);
  const url = new URL(`${API_BASE.replace(/\/$/, '')}/${name}`, window.location.origin);
  Object.entries(opts.query ?? {}).forEach(([k, v]) => url.searchParams.set(k, v));
  // apikey + Authorization مطلوبان لبوابة Supabase؛ المفتاح العام فقط عند عدم وجود جلسة
  const headers: Record<string, string> = { 'Content-Type': 'application/json', apikey: env.supabaseAnonKey, Authorization: `Bearer ${env.supabaseAnonKey}` };
  if (opts.auth !== false) {
    const { data } = await supabase.auth.getSession();
    if (data.session?.access_token) headers.Authorization = `Bearer ${data.session.access_token}`;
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
