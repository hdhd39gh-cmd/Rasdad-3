// إنشاء المديرة الأولى (المالك) مرة واحدة فقط، باستخدام SETUP_TOKEN سري ثم يُغلق الإعداد نهائيًا.
import { z } from 'npm:zod@4.6.7';
import { handler, json, readJson, HttpError, requireEnv, zodMessage } from '../_shared/http.ts';
import { adminClient, rateLimit, ipHash, audit } from '../_shared/supabase.ts';
import { timingSafeEqual } from '../_shared/codes.ts';

const Body = z.object({
  setup_token: z.string().min(32, 'رمز الإعداد غير صحيح').max(256),
  full_name: z.string().trim().min(3, 'الاسم قصير').max(120),
  email: z.email('بريد غير صحيح').max(254),
  password: z.string().min(10, 'كلمة المرور 10 أحرف على الأقل').max(128)
    .regex(/[A-Za-z]/, 'يجب أن تحتوي حرفًا').regex(/[0-9]/, 'يجب أن تحتوي رقمًا'),
  school_name: z.string().trim().min(3).max(200).optional(),
});

Deno.serve(handler(async (req) => {
  const db = adminClient();
  const { data: state } = await db.from('setup_state').select('completed_at').eq('id', 1).single();
  if (req.method === 'GET') return json(req, { completed: Boolean(state?.completed_at) });
  if (req.method !== 'POST') throw new HttpError(405, 'طريقة غير مدعومة');
  if (state?.completed_at) throw new HttpError(410, 'تم إعداد المنصة مسبقًا ورابط الإعداد مغلق', 'setup_closed');

  await rateLimit('setup:' + (await ipHash(req)), 5, 3600);
  const parsed = Body.safeParse(await readJson(req));
  if (!parsed.success) throw new HttpError(400, zodMessage(parsed.error.issues), 'validation');
  const body = parsed.data;
  const expected = requireEnv('SETUP_TOKEN');
  if (expected.length < 32 || !timingSafeEqual(body.setup_token, expected)) {
    throw new HttpError(403, 'رمز الإعداد غير صحيح', 'bad_setup_token');
  }

  // قفل ذري: نحجز الإعداد قبل إنشاء الحساب لمنع السباق بين طلبين
  const { data: locked } = await db.from('setup_state').update({ completed_at: new Date().toISOString() })
    .eq('id', 1).is('completed_at', null).select('id');
  if (!locked?.length) throw new HttpError(410, 'تم إعداد المنصة مسبقًا', 'setup_closed');

  const { data: created, error } = await db.auth.admin.createUser({
    email: body.email.toLowerCase(), password: body.password, email_confirm: true,
    user_metadata: { full_name: body.full_name },
  });
  if (error || !created.user) {
    await db.from('setup_state').update({ completed_at: null }).eq('id', 1);
    throw new HttpError(400, 'تعذر إنشاء الحساب: ' + (error?.message ?? ''), 'create_failed');
  }
  const uid = created.user.id;
  const { error: pErr } = await db.from('profiles').insert({
    id: uid, full_name: body.full_name, role: 'owner', email: body.email.toLowerCase(), job_title: 'مديرة المدرسة', created_by: uid,
  });
  if (pErr) {
    await db.auth.admin.deleteUser(uid);
    await db.from('setup_state').update({ completed_at: null }).eq('id', 1);
    throw pErr;
  }
  await db.from('setup_state').update({ owner_id: uid }).eq('id', 1);
  await db.from('school_settings').update({ principal_name: body.full_name, ...(body.school_name ? { school_name: body.school_name } : {}) }).eq('id', 1);
  await audit(uid, 'bootstrap_owner', 'profiles', uid, {});
  return json(req, { ok: true, message: 'تم إنشاء حساب المديرة وإغلاق رابط الإعداد' }, 201);
}));
