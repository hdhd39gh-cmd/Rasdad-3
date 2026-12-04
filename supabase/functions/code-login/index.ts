// دخول المعلمة برمز أو رابط خاص: يُتحقق من تجزئة الرمز وصلاحيته ثم تُنشأ جلسة Supabase حقيقية.
// الرابط وحده ليس مصدر الأمان: كل عملية لاحقة تمر عبر JWT و RLS.
import { z } from 'npm:zod@4.6.7';
import { handler, json, readJson, HttpError } from '../_shared/http.ts';
import { adminClient, anonClient, rateLimit, ipHash, pepper, audit } from '../_shared/supabase.ts';
import { hashSecret, isValidCodeFormat, normalizeCode } from '../_shared/codes.ts';

const Body = z.object({ code: z.string().min(8).max(40) });
const INVALID = 'رمز الدخول غير صحيح أو منتهي أو ملغى';

Deno.serve(handler(async (req) => {
  if (req.method !== 'POST') throw new HttpError(405, 'طريقة غير مدعومة');
  const ip = await ipHash(req);
  await rateLimit('code-ip:' + ip, 20, 900);
  const db = adminClient();

  // القفل على مستوى عنوان IP (لأن الرمز الخاطئ لا يحدد مستخدمة)
  const ipIdent = 'code-ip:' + ip;
  const { data: lock } = await db.rpc('login_lock_status', { p_identifier_hash: ipIdent });
  if (lock?.locked) throw new HttpError(423, 'تم قفل المحاولة مؤقتًا بسبب رموز خاطئة متكررة. حاولي لاحقًا', 'locked');

  const parsed = Body.safeParse(await readJson(req, 2048));
  const code = parsed.success ? normalizeCode(parsed.data.code) : '';
  const fail = async () => {
    await db.from('login_attempts').insert({ identifier_hash: ipIdent, kind: 'code', success: false, ip_hash: ip });
    throw new HttpError(401, INVALID, 'invalid_code');
  };
  if (!parsed.success || !isValidCodeFormat(code)) return await fail();

  const hash = await hashSecret(code, pepper());
  const { data: ac } = await db.from('access_codes')
    .select('id, profile_id, expires_at, status, use_count, profiles!inner(id, is_active)')
    .eq('code_hash', hash).maybeSingle();
  if (!ac || ac.status !== 'active' || new Date(ac.expires_at) < new Date() || !(ac as any).profiles?.is_active) {
    return await fail();
  }

  const { data: user, error: uErr } = await db.auth.admin.getUserById(ac.profile_id);
  if (uErr || !user.user?.email) return await fail();

  // إنشاء جلسة: رابط سحري داخلي يُتحقق منه فورًا في الخادم (لا يُرسل بريد)
  const { data: link, error: lErr } = await db.auth.admin.generateLink({ type: 'magiclink', email: user.user.email });
  if (lErr || !link.properties?.hashed_token) throw new Error('generateLink failed');
  const { data: verified, error: vErr } = await anonClient().auth.verifyOtp({ token_hash: link.properties.hashed_token, type: 'magiclink' });
  if (vErr || !verified.session) throw new Error('verifyOtp failed');

  await db.from('access_codes').update({ last_used_at: new Date().toISOString(), use_count: (ac.use_count ?? 0) + 1 }).eq('id', ac.id);
  await db.from('login_attempts').insert({ identifier_hash: ipIdent, kind: 'code', success: true, ip_hash: ip, profile_id: ac.profile_id });
  await audit(ac.profile_id, 'login', 'profiles', ac.profile_id, { method: 'access_code' });
  return json(req, {
    session: { access_token: verified.session.access_token, refresh_token: verified.session.refresh_token },
  });
}));
