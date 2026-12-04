// إصدار رموز دخول المعلمات وتدويرها وإلغاؤها. يُعاد الرمز الأصلي مرة واحدة فقط عند الإنشاء،
// ويُخزن في قاعدة البيانات كتجزئة SHA-256 مع pepper سري.
import { z } from 'npm:zod@4.6.7';
import { handler, json, readJson, HttpError, zodMessage } from '../_shared/http.ts';
import { adminClient, getCaller, requirePerm, rateLimit, pepper, audit, settings } from '../_shared/supabase.ts';
import { generateAccessCode, hashSecret, codeHint } from '../_shared/codes.ts';

const Body = z.discriminatedUnion('action', [
  z.object({ action: z.literal('issue'), profile_id: z.uuid(), valid_days: z.number().int().min(1).max(365).optional() }),
  z.object({ action: z.literal('revoke'), code_id: z.uuid() }),
  z.object({ action: z.literal('revoke_all'), profile_id: z.uuid() }),
]);

Deno.serve(handler(async (req) => {
  if (req.method !== 'POST') throw new HttpError(405, 'طريقة غير مدعومة');
  const caller = await getCaller(req);
  requirePerm(caller, 'codes.manage');
  await rateLimit('codes:' + caller.id, 40, 600);
  const parsed = Body.safeParse(await readJson(req, 4096));
  if (!parsed.success) throw new HttpError(400, zodMessage(parsed.error.issues), 'validation');
  const body = parsed.data;
  const db = adminClient();
  const now = new Date().toISOString();

  if (body.action === 'issue') {
    const { data: target } = await db.from('profiles').select('id, full_name, is_active, role').eq('id', body.profile_id).maybeSingle();
    if (!target?.is_active) throw new HttpError(404, 'المستخدمة غير موجودة أو معطلة', 'not_found');
    if (target.role === 'owner') throw new HttpError(400, 'حساب المالك يدخل بالبريد وكلمة المرور فقط', 'owner_code');
    // التدوير: إلغاء أي رمز نشط سابق قبل إصدار الجديد
    await db.from('access_codes').update({ status: 'revoked', revoked_at: now }).eq('profile_id', target.id).eq('status', 'active');
    const days = body.valid_days ?? (await settings()).access_code_valid_days ?? 90;
    const code = generateAccessCode();
    const expires = new Date(Date.now() + days * 86_400_000).toISOString();
    const { data: row, error } = await db.from('access_codes').insert({
      profile_id: target.id, code_hash: await hashSecret(code.replace(/-/g, ''), pepper()), code_hint: codeHint(code),
      expires_at: expires, created_by: caller.id,
    }).select('id').single();
    if (error) throw error;
    await audit(caller.id, 'issue_access_code', 'access_codes', row.id, { profile_id: target.id, valid_days: days });
    const appUrl = (Deno.env.get('APP_URL') ?? '').replace(/\/$/, '');
    // الرمز في جزء # من الرابط حتى لا يصل إلى سجلات الخوادم
    return json(req, { code, expires_at: expires, link: appUrl ? `${appUrl}/t#${code}` : null, full_name: target.full_name }, 201);
  }
  if (body.action === 'revoke') {
    const { data, error } = await db.from('access_codes').update({ status: 'revoked', revoked_at: now }).eq('id', body.code_id).eq('status', 'active').select('id');
    if (error) throw error;
    if (!data?.length) throw new HttpError(404, 'الرمز غير موجود أو ملغى مسبقًا', 'not_found');
    await audit(caller.id, 'revoke_access_code', 'access_codes', body.code_id, {});
    return json(req, { ok: true });
  }
  const { data } = await db.from('access_codes').update({ status: 'revoked', revoked_at: now }).eq('profile_id', body.profile_id).eq('status', 'active').select('id');
  await audit(caller.id, 'revoke_all_codes', 'access_codes', null, { profile_id: body.profile_id, count: data?.length ?? 0 });
  return json(req, { ok: true, revoked: data?.length ?? 0 });
}));
