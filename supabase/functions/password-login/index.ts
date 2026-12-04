// دخول بالبريد وكلمة المرور عبر الخادم لتطبيق القفل التدريجي وتسجيل المحاولات.
import { z } from 'npm:zod@4.6.7';
import { handler, json, readJson, HttpError } from '../_shared/http.ts';
import { adminClient, anonClient, rateLimit, ipHash, pepper, audit } from '../_shared/supabase.ts';
import { hashSecret } from '../_shared/codes.ts';

const Body = z.object({ email: z.email().max(254), password: z.string().min(1).max(128) });
const GENERIC = 'البريد أو كلمة المرور غير صحيحة';

Deno.serve(handler(async (req) => {
  if (req.method !== 'POST') throw new HttpError(405, 'طريقة غير مدعومة');
  const ip = await ipHash(req);
  await rateLimit('pwd-ip:' + ip, 30, 900);
  const parsed = Body.safeParse(await readJson(req, 4096));
  if (!parsed.success) throw new HttpError(400, GENERIC, 'invalid_credentials');
  const email = parsed.data.email.toLowerCase();
  const ident = await hashSecret('email:' + email, pepper());
  const db = adminClient();

  const { data: lock } = await db.rpc('login_lock_status', { p_identifier_hash: ident });
  if (lock?.locked) {
    throw new HttpError(423, `تم قفل الدخول مؤقتًا بسبب محاولات فاشلة متكررة. حاولي بعد ${new Date(lock.until).toLocaleTimeString('ar-SA')}`, 'locked');
  }

  const { data, error } = await anonClient().auth.signInWithPassword({ email, password: parsed.data.password });
  const profile = data?.user
    ? (await db.from('profiles').select('id, is_active').eq('id', data.user.id).maybeSingle()).data
    : null;
  const success = !error && !!data.session && !!profile?.is_active;
  await db.from('login_attempts').insert({ identifier_hash: ident, kind: 'password', success, ip_hash: ip, profile_id: profile?.id ?? null });

  if (!success) {
    if (data?.session) await db.auth.admin.signOut(data.session.access_token).catch(() => {});
    const remaining = Math.max(0, (lock?.remaining ?? 1) - 1);
    throw new HttpError(401, remaining > 0 ? `${GENERIC} (المتبقي ${remaining} محاولات)` : GENERIC, 'invalid_credentials');
  }
  await audit(profile!.id, 'login', 'profiles', profile!.id, { method: 'password' });
  return json(req, {
    session: { access_token: data.session!.access_token, refresh_token: data.session!.refresh_token },
  });
}));
