// تسجيل مسؤولة المنصة أول مرة (مديرة المدرسة أو رائدة النشاط) — يعمل مرة واحدة فقط ثم يُغلق نهائيًا.
import { z } from 'zod';
import { handler, json, readJson, HttpError, zodMessage } from '../lib/http.ts';
import { adminClient, anonClient, rateLimit, ipHash, audit } from '../lib/supabase.ts';
import { normalizeNationalId, isValidNationalId } from '../lib/codes.ts';
import { internalEmail } from '../lib/accounts.ts';

const Body = z.object({
  full_name: z.string().trim().min(3, 'الاسم قصير').max(120),
  national_id: z.string().max(20).transform(normalizeNationalId).refine(isValidNationalId, 'رقم الهوية 10 أرقام ويبدأ بـ 1 أو 2'),
  job_title: z.enum(['مديرة المدرسة', 'رائدة النشاط']),
  school_name: z.string().trim().min(3, 'اسم المدرسة مطلوب').max(200),
  password: z.string().min(8, 'كلمة المرور 8 أحرف على الأقل').max(128)
    .regex(/[A-Za-z؀-ۿ]/, 'يجب أن تحتوي حرفًا').regex(/[0-9]/, 'يجب أن تحتوي رقمًا'),
});

export default handler(async (req) => {
  const db = adminClient();
  const { data: state } = await db.from('setup_state').select('completed_at').eq('id', 1).single();
  if (req.method === 'GET') return json(req, { completed: Boolean(state?.completed_at) });
  if (req.method !== 'POST') throw new HttpError(405, 'طريقة غير مدعومة');
  if (state?.completed_at) throw new HttpError(410, 'تم تسجيل مسؤولة المنصة مسبقًا. استخدمي تسجيل الدخول', 'setup_closed');
  await rateLimit('setup:' + (await ipHash(req)), 10, 3600);
  const parsed = Body.safeParse(await readJson(req));
  if (!parsed.success) throw new HttpError(400, zodMessage(parsed.error.issues), 'validation');
  const b = parsed.data;

  // حجز ذري: يمنع تسجيل حسابين في نفس اللحظة
  const { data: locked } = await db.from('setup_state').update({ completed_at: new Date().toISOString() }).eq('id', 1).is('completed_at', null).select('id');
  if (!locked?.length) throw new HttpError(410, 'تم تسجيل مسؤولة المنصة مسبقًا', 'setup_closed');
  const rollback = async (uid?: string) => {
    if (uid) await db.auth.admin.deleteUser(uid);
    await db.from('setup_state').update({ completed_at: null }).eq('id', 1);
  };
  const email = internalEmail();
  const { data: created, error } = await db.auth.admin.createUser({ email, password: b.password, email_confirm: true, user_metadata: { full_name: b.full_name } });
  if (error || !created.user) { await rollback(); throw new HttpError(400, 'تعذر إنشاء الحساب: ' + (error?.message ?? ''), 'create_failed'); }
  const uid = created.user.id;
  const now = new Date().toISOString();
  const { error: pErr } = await db.from('profiles').insert({ id: uid, full_name: b.full_name, role: 'owner', job_title: b.job_title, activated_at: now, created_by: uid });
  const { error: iErr } = pErr ? { error: pErr } : await db.from('user_identities').insert({ profile_id: uid, national_id: b.national_id, created_by: uid });
  if (pErr || iErr) { await rollback(uid); throw pErr ?? iErr; }
  await db.from('setup_state').update({ owner_id: uid }).eq('id', 1);
  await db.from('school_settings').update({
    school_name: b.school_name,
    ...(b.job_title === 'مديرة المدرسة' ? { principal_name: b.full_name } : { coordinator_name: b.full_name }),
  }).eq('id', 1);
  await audit(uid, 'bootstrap_owner', 'profiles', uid, {});
  const { data: s } = await anonClient().auth.signInWithPassword({ email, password: b.password });
  return json(req, { ok: true, session: s?.session ? { access_token: s.session.access_token, refresh_token: s.session.refresh_token } : null }, 201);
});
