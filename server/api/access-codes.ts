// رموز التفعيل: إصدار رمز جديد (للتفعيل أو لنسيان كلمة المرور) أو إلغاؤه. الرمز يظهر مرة واحدة ويُخزن كتجزئة.
import { z } from 'zod';
import { handler, json, readJson, HttpError, zodMessage } from '../lib/http.ts';
import { adminClient, getCaller, requirePerm, rateLimit, audit } from '../lib/supabase.ts';
import { issueActivationCode } from '../lib/accounts.ts';

const Body = z.discriminatedUnion('action', [
  z.object({ action: z.literal('issue'), profile_id: z.uuid(), valid_days: z.number().int().min(1).max(365).optional() }),
  z.object({ action: z.literal('revoke_all'), profile_id: z.uuid() }),
]);

export default handler(async (req) => {
  if (req.method !== 'POST') throw new HttpError(405, 'طريقة غير مدعومة');
  const caller = await getCaller(req);
  requirePerm(caller, 'codes.manage');
  await rateLimit('codes:' + caller.id, 60, 600);
  const parsed = Body.safeParse(await readJson(req, 4096));
  if (!parsed.success) throw new HttpError(400, zodMessage(parsed.error.issues), 'validation');
  const body = parsed.data;
  const db = adminClient();
  if (body.profile_id === caller.id) throw new HttpError(400, 'لا يمكنك إصدار رمز لحسابك؛ غيّري كلمة مرورك من ملفك', 'self');
  const { data: target } = await db.from('profiles').select('id, full_name, is_active, role').eq('id', body.profile_id).maybeSingle();
  if (!target) throw new HttpError(404, 'المستخدمة غير موجودة', 'not_found');
  if (target.role === 'owner' && caller.role !== 'owner') throw new HttpError(403, 'لا يمكن إصدار رمز لمسؤولة المنصة');

  if (body.action === 'issue') {
    if (!target.is_active) throw new HttpError(400, 'الحساب معطل؛ فعّليه أولًا', 'inactive');
    const r = await issueActivationCode(db, target.id, caller.id, body.valid_days);
    await audit(caller.id, 'issue_access_code', 'access_codes', r.id, { profile_id: target.id });
    return json(req, { code: r.code, expires_at: r.expires_at, full_name: target.full_name }, 201);
  }
  const { data } = await db.from('access_codes').update({ status: 'revoked', revoked_at: new Date().toISOString() }).eq('profile_id', body.profile_id).eq('status', 'active').select('id');
  await audit(caller.id, 'revoke_all_codes', 'access_codes', null, { profile_id: body.profile_id, count: data?.length ?? 0 });
  return json(req, { ok: true, revoked: data?.length ?? 0 });
});
