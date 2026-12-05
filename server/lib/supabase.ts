// عملاء Supabase في الخادم وتحديد هوية المستدعية من JWT وقراءة صلاحياتها من قاعدة البيانات.
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { HttpError, requireEnv, clientIp } from './http.ts';
import { hashSecret } from './codes.ts';
import { env } from './env.ts';

let admin: SupabaseClient | null = null;

/** عميل بصلاحية service_role — داخل الوظائف الخادمية فقط، لا يصل للمتصفح أبدًا */
export function adminClient(): SupabaseClient {
  if (!admin) {
    admin = createClient(requireEnv('SUPABASE_URL'), requireEnv('SUPABASE_SERVICE_ROLE_KEY'), {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return admin;
}

/** عميل عام لعمليات الدخول (signInWithPassword / verifyOtp) دون حفظ جلسة */
export function anonClient(): SupabaseClient {
  return createClient(requireEnv('SUPABASE_URL'), requireEnv('SUPABASE_ANON_KEY'), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export interface Caller {
  id: string;
  role: 'owner' | 'coordinator' | 'teacher' | 'supervisor';
  full_name: string;
  permissions: Set<string>;
}

/** التحقق من JWT ثم جلب الدور والصلاحيات من قاعدة البيانات (لا نثق بأي دور مرسل من المتصفح) */
export async function getCaller(req: Request): Promise<Caller> {
  const token = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!token) throw new HttpError(401, 'يلزم تسجيل الدخول', 'unauthenticated');
  const db = adminClient();
  const { data, error } = await db.auth.getUser(token);
  if (error || !data.user) throw new HttpError(401, 'انتهت الجلسة، سجلي الدخول مجددًا', 'unauthenticated');
  const { data: profile } = await db.from('profiles').select('id, role, full_name, is_active').eq('id', data.user.id).maybeSingle();
  if (!profile || !profile.is_active) throw new HttpError(403, 'الحساب غير مفعل', 'inactive');
  const { data: perms } = await db.from('role_permissions').select('permission_key').eq('role_key', profile.role);
  return {
    id: profile.id,
    role: profile.role,
    full_name: profile.full_name,
    permissions: new Set((perms ?? []).map((p: { permission_key: string }) => p.permission_key)),
  };
}

export function requirePerm(caller: Caller, perm: string) {
  if (!caller.permissions.has(perm)) throw new HttpError(403, 'لا تملكين صلاحية تنفيذ هذه العملية', 'forbidden');
}

/** الملح السري لتجزئة الرموز: ACCESS_CODE_PEPPER إن وُجد، وإلا يُشتق من مفتاح الخدمة
 *  (المتوفر تلقائيًا في Supabase Edge Functions) — فلا يلزم ضبط أي سر يدويًا. */
export function pepper(): string {
  return env('ACCESS_CODE_PEPPER') || 'derived-from-service-key:' + requireEnv('SUPABASE_SERVICE_ROLE_KEY');
}

/** حد معدل عام: يرمي 429 عند التجاوز */
export async function rateLimit(key: string, limit: number, windowSeconds: number) {
  const { data, error } = await adminClient().rpc('rate_limit_hit', { p_key: key, p_limit: limit, p_window_seconds: windowSeconds });
  if (error) throw error;
  if (data === false) throw new HttpError(429, 'محاولات كثيرة، انتظري قليلًا ثم أعيدي المحاولة', 'rate_limited');
}

export async function ipHash(req: Request): Promise<string> {
  return (await hashSecret('ip:' + clientIp(req), pepper())).slice(0, 32);
}

export async function audit(actor: string | null, action: string, table: string | null, record: string | null, details: Record<string, unknown> = {}) {
  await adminClient().from('audit_logs').insert({ actor_id: actor, action, table_name: table, record_id: record, details });
}

export async function settings() {
  const { data } = await adminClient().from('school_settings').select('*').eq('id', 1).single();
  return data as Record<string, any>;
}
