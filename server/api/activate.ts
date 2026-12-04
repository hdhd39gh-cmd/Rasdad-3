// تفعيل الحساب: رقم الهوية + رمز التفعيل + كلمة مرور جديدة، ثم دخول مباشر
// يُستخدم أيضًا لإعادة تعيين كلمة المرور عندما تصدر الإدارة رمزًا جديدًا.
import { z } from 'zod';
import { handler, json, readJson, HttpError, zodMessage } from '../lib/http.ts';
import { adminClient, anonClient, rateLimit, ipHash, pepper, audit } from '../lib/supabase.ts';
import { hashSecret, normalizeNationalId, isValidNationalId, normalizeCode, isValidCodeFormat, timingSafeEqual } from '../lib/codes.ts';
import { findByNationalId } from '../lib/accounts.ts';

const Body = z.object({
  national_id: z.string().max(20),
  code: z.string().max(20),
  password: z.string().min(8, 'كلمة المرور 8 أحرف على الأقل').max(128)
    .regex(/[A-Za-z؀-ۿ]/, 'يجب أن تحتوي حرفًا').regex(/[0-9]/, 'يجب أن تحتوي رقمًا'),
});
const INVALID = 'رقم الهوية أو رمز التفعيل غير صحيح أو منتهي';

export default handler(async (req) => {
  if (req.method !== 'POST') throw new HttpError(405, 'طريقة غير مدعومة');
  const ip = await ipHash(req);
  await rateLimit('act-ip:' + ip, 20, 900);
  const parsed = Body.safeParse(await readJson(req, 4096));
  if (!parsed.success) throw new HttpError(400, zodMessage(parsed.error.issues), 'validation');
  const nid = normalizeNationalId(parsed.data.national_id);
  const code = normalizeCode(parsed.data.code);
  if (!isValidNationalId(nid)) throw new HttpError(400, 'أدخلي رقم هوية صحيحًا (10 أرقام)', 'validation');
  const db = adminClient();
  const ident = await hashSecret('act:' + nid, pepper());
  const { data: lock } = await db.rpc('login_lock_status', { p_identifier_hash: ident });
  if (lock?.locked) throw new HttpError(423, 'تم قفل التفعيل مؤقتًا بسبب محاولات خاطئة متكررة. حاولي لاحقًا', 'locked');

  const fail = async (profileId: string | null) => {
    await db.from('login_attempts').insert({ identifier_hash: ident, kind: 'code', success: false, ip_hash: ip, profile_id: profileId });
    throw new HttpError(401, INVALID, 'invalid_code');
  };
  const account = await findByNationalId(db, nid);
  if (!account?.is_active || !isValidCodeFormat(code)) return await fail(account?.profile_id ?? null);
  const hash = await hashSecret(code, pepper());
  const { data: ac } = await db.from('access_codes').select('id, code_hash, expires_at')
    .eq('profile_id', account.profile_id).eq('status', 'active').maybeSingle();
  if (!ac || !timingSafeEqual(ac.code_hash, hash) || new Date(ac.expires_at) < new Date()) return await fail(account.profile_id);

  const { error: uErr } = await db.auth.admin.updateUserById(account.profile_id, { password: parsed.data.password });
  if (uErr) throw new HttpError(400, 'تعذر حفظ كلمة المرور، اختاري كلمة مرور أقوى', 'weak_password');
  const now = new Date().toISOString();
  await db.from('access_codes').update({ status: 'used', last_used_at: now, use_count: 1 }).eq('id', ac.id);
  await db.from('profiles').update({ activated_at: now }).eq('id', account.profile_id);
  await db.from('login_attempts').insert({ identifier_hash: ident, kind: 'code', success: true, ip_hash: ip, profile_id: account.profile_id });
  await audit(account.profile_id, 'activate_account', 'profiles', account.profile_id, {});

  const { data, error } = await anonClient().auth.signInWithPassword({ email: account.email, password: parsed.data.password });
  if (error || !data.session) throw new Error('sign-in after activation failed');
  return json(req, { session: { access_token: data.session.access_token, refresh_token: data.session.refresh_token } });
});
