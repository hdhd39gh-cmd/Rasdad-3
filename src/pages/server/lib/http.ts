import { env } from './env.ts';

// استجابات HTTP موحدة، CORS مقيد (الموقع والخادم على نفس النطاق في Render)، ومعالجة أخطاء مركزية برسائل عربية.

export class HttpError extends Error {
  status: number;
  code: string;
  constructor(status: number, message: string, code = 'error') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function allowedOrigins(): string[] {
  return (env('ALLOWED_ORIGINS') ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

export function corsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get('origin') ?? '';
  const list = allowedOrigins();
  // بدون قائمة محددة: نسمح لنفس الأصل الذي أرسل الطلب (الحماية الفعلية بالجلسة وRLS)
  const allow = list.length === 0 ? origin || '*' : list.includes(origin) ? origin : list[0];
  return {
    'Access-Control-Allow-Origin': allow,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

const securityHeaders = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
};

export function json(req: Request, body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders(req), ...securityHeaders } });
}

/** غلاف موحد: OPTIONS، فحص الأصل، تحويل الأخطاء لرسائل آمنة دون تسريب تفاصيل داخلية */
export function handler(fn: (req: Request) => Promise<Response>) {
  return async (req: Request): Promise<Response> => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders(req) });
    const origin = req.headers.get('origin');
    const list = allowedOrigins();
    if (origin && list.length > 0 && !list.includes(origin)) {
      return json(req, { error: 'مصدر الطلب غير مسموح', code: 'origin_denied' }, 403);
    }
    try {
      return await fn(req);
    } catch (e) {
      if (e instanceof HttpError) return json(req, { error: e.message, code: e.code }, e.status);
      // تسجيل مختصر بدون بيانات حساسة
      console.error('[api-error]', (e as Error)?.name, (e as Error)?.message?.slice(0, 200));
      return json(req, { error: 'حدث خطأ غير متوقع في الخادم، حاولي مرة أخرى', code: 'internal' }, 500);
    }
  };
}

export async function readJson<T = unknown>(req: Request, maxBytes = 512_000): Promise<T> {
  const len = Number(req.headers.get('content-length') ?? '0');
  if (len > maxBytes) throw new HttpError(413, 'حجم الطلب كبير جدًا', 'too_large');
  const text = await req.text();
  if (text.length > maxBytes) throw new HttpError(413, 'حجم الطلب كبير جدًا', 'too_large');
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new HttpError(400, 'صيغة الطلب غير صحيحة', 'bad_json');
  }
}

export function clientIp(req: Request): string {
  return (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || req.headers.get('cf-connecting-ip') || 'unknown';
}

export function requireEnv(name: string): string {
  const v = env(name);
  if (!v) throw new Error(`متغير البيئة ${name} غير مضبوط`);
  return v;
}

/** تحويل أخطاء Zod لرسالة عربية مختصرة */
export function zodMessage(issues: { path: PropertyKey[]; message: string }[]): string {
  return issues.slice(0, 3).map((i) => (i.path.length ? `${i.path.join('.')}: ` : '') + i.message).join('، ');
}
