// أدوات الحسابات: البحث برقم الهوية، إصدار رموز التفعيل، والبريد الداخلي غير المرئي لـ Supabase Auth
import type { SupabaseClient } from '@supabase/supabase-js';
import { generateAccessCode, hashSecret, codeHint } from './codes.ts';
import { pepper, settings } from './supabase.ts';
import { env } from './env.ts';

/** Supabase Auth يتطلب بريدًا؛ نستخدم بريدًا داخليًا لا يُرسل إليه شيء، والدخول الفعلي برقم الهوية */
export function internalEmail(): string {
  const domain = env('STAFF_EMAIL_DOMAIN') || 'staff.example.org';
  return `u-${crypto.randomUUID()}@${domain}`;
}

export interface Account { profile_id: string; is_active: boolean; full_name: string; role: string; email: string }

export async function findByNationalId(db: SupabaseClient, nationalId: string): Promise<Account | null> {
  const { data: ident } = await db.from('user_identities').select('profile_id, profiles!inner(id, is_active, full_name, role)').eq('national_id', nationalId).maybeSingle();
  if (!ident) return null;
  const p = (ident as any).profiles;
  const { data: u } = await db.auth.admin.getUserById(ident.profile_id);
  if (!u?.user?.email) return null;
  return { profile_id: ident.profile_id, is_active: p.is_active, full_name: p.full_name, role: p.role, email: u.user.email };
}

/** إصدار رمز تفعيل جديد (يلغي أي رمز نشط سابق). يُعاد الرمز مرة واحدة ويُخزن كتجزئة فقط */
export async function issueActivationCode(db: SupabaseClient, profileId: string, actor: string, validDays?: number) {
  const now = new Date().toISOString();
  await db.from('access_codes').update({ status: 'revoked', revoked_at: now }).eq('profile_id', profileId).eq('status', 'active');
  const days = validDays ?? (await settings()).access_code_valid_days ?? 30;
  const code = generateAccessCode();
  const expires = new Date(Date.now() + days * 86_400_000).toISOString();
  const { data, error } = await db.from('access_codes').insert({
    profile_id: profileId, code_hash: await hashSecret(code.replace(/-/g, ''), pepper()), code_hint: codeHint(code),
    expires_at: expires, created_by: actor,
  }).select('id').single();
  if (error) throw error;
  return { id: data.id as string, code, expires_at: expires };
}
