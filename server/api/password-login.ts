// الدخول برقم الهوية وكلمة المرور عبر الخادم مع القفل التدريجي وتسجيل المحاولات
import { z } from 'zod';
import { handler, json, readJson, HttpError } from '../lib/http.ts';
import { adminClient, anonClient, rateLimit, ipHash, pepper, audit } from '../lib/supabase.ts';
import { hashSecret, normalizeNationalId, isValidNationalId } from '../lib/codes.ts';
import { findByNationalId } from '../lib/accounts.ts';

const Body = z.object({ national_id: z.string().max(20), password: z.string().min(1).max(128) });
const GENERIC = 'رقم الهوية أو كلمة المرور غير صحيحة';

export default handler(async (req) => {
  if (req.method !== 'POST') throw new HttpError(405, 'طريقة غير مدعومة');
  const ip = await ipHash(req);
  await rateLimit('pwd-ip:' + ip, 30, 900);
  const parsed = Body.safeParse(await readJson(req, 4096));
  const nid = parsed.success ? normalizeNationalId(parsed.data.national_id) : '';
  if (!parsed.success || !isValidNationalId(nid)) throw new HttpError(400, 'أدخلي رقم هوية صحيحًا (10 أرقام)', 'invalid_credentials');
  const ident = await hashSecret('nid:' + nid, pepper());
  const db = adminClient();

  const { data: lock } = await db.rpc('login_lock_status', { p_identifier_hash: ident });
  if (lock?.locked) {
    throw new HttpError(423, `تم قفل الدخول مؤقتًا بسبب محاولات فاشلة متكررة. حاولي بعد ${new Date(lock.until).toLocaleTimeString('ar-SA')}`, 'locked');
  }
  const account = await findByNationalId(db, nid);
  let session: { access_token: string; refresh_token: string } | null = null;
  if (account?.is_active) {
    const { data, error } = await anonClient().auth.signInWithPassword({ email: account.email, password: parsed.data.password });
    if (!error && data.session) session = { access_token: data.session.access_token, refresh_token: data.session.refresh_token };
  }
  await db.from('login_attempts').insert({ identifier_hash: ident, kind: 'password', success: !!session, ip_hash: ip, profile_id: account?.profile_id ?? null });
  if (!session) {
    const remaining = Math.max(0, (lock?.remaining ?? 1) - 1);
    throw new HttpError(401, remaining > 0 ? `${GENERIC} (المتبقي ${remaining} محاولات)` : GENERIC, 'invalid_credentials');
  }
  await audit(account!.profile_id, 'login', 'profiles', account!.profile_id, { method: 'national_id' });
  return json(req, { session });
});
