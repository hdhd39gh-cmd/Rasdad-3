// إدارة المستخدمات: إضافة فردية أو جماعية برقم الهوية والصلاحية مع رمز تفعيل لكل مستخدمة، وتعديل الدور والحالة.
import { z } from 'zod';
import { handler, json, readJson, HttpError, zodMessage } from '../lib/http.ts';
import { adminClient, getCaller, requirePerm, rateLimit, audit } from '../lib/supabase.ts';
import { normalizeNationalId, isValidNationalId } from '../lib/codes.ts';
import { internalEmail, issueActivationCode } from '../lib/accounts.ts';

const Role = z.enum(['owner', 'coordinator', 'teacher', 'supervisor']);
const opt = (max: number) => z.string().trim().max(max).optional().or(z.literal('').transform(() => undefined));
const phone = z.string().trim().regex(/^[0-9+ ]{7,20}$/, 'رقم جوال غير صحيح').optional().or(z.literal('').transform(() => undefined));
const UserFields = z.object({
  full_name: z.string().trim().min(3, 'الاسم قصير').max(120),
  national_id: z.string().max(20).transform(normalizeNationalId).refine(isValidNationalId, 'رقم الهوية 10 أرقام ويبدأ بـ 1 أو 2'),
  role: Role.default('teacher'),
  phone, job_title: opt(120), specialty: opt(120), employee_no: opt(30),
});

const Body = z.discriminatedUnion('action', [
  z.object({ action: z.literal('create'), user: UserFields }),
  z.object({ action: z.literal('import'), users: z.array(UserFields).min(1).max(300) }),
  z.object({
    action: z.literal('update'), id: z.uuid(),
    patch: z.object({ role: Role.optional(), is_active: z.boolean().optional(), full_name: z.string().trim().min(3).max(120).optional(),
      job_title: opt(120), specialty: opt(120), phone }),
  }),
]);

async function createOne(db: ReturnType<typeof adminClient>, u: z.infer<typeof UserFields>, actor: string) {
  const { data: exists } = await db.from('user_identities').select('profile_id').eq('national_id', u.national_id).maybeSingle();
  if (exists) throw new HttpError(400, `«${u.full_name}»: رقم الهوية مسجل مسبقًا`, 'duplicate');
  // كلمة مرور عشوائية مؤقتة لا يعرفها أحد؛ المستخدمة تختار كلمتها عند التفعيل
  const { data, error } = await db.auth.admin.createUser({ email: internalEmail(), password: crypto.randomUUID() + crypto.randomUUID(), email_confirm: true, user_metadata: { full_name: u.full_name } });
  if (error || !data.user) throw new HttpError(400, `«${u.full_name}»: تعذر إنشاء الحساب`, 'create_failed');
  const uid = data.user.id;
  const { error: pErr } = await db.from('profiles').insert({
    id: uid, full_name: u.full_name, role: u.role, phone: u.phone ?? null, job_title: u.job_title ?? null,
    specialty: u.specialty ?? null, employee_no: u.employee_no ?? null, created_by: actor,
  });
  const { error: iErr } = pErr ? { error: pErr } : await db.from('user_identities').insert({ profile_id: uid, national_id: u.national_id, created_by: actor });
  if (pErr || iErr) {
    await db.auth.admin.deleteUser(uid);
    throw new HttpError(400, `«${u.full_name}»: ${(pErr ?? iErr)!.code === '23505' ? 'بيانات مكررة (رقم الهوية أو الرقم الوظيفي)' : 'بيانات غير صالحة'}`, 'create_failed');
  }
  const code = await issueActivationCode(db, uid, actor);
  return { id: uid, code: code.code, expires_at: code.expires_at };
}

export default handler(async (req) => {
  if (req.method !== 'POST') throw new HttpError(405, 'طريقة غير مدعومة');
  const caller = await getCaller(req);
  requirePerm(caller, 'users.manage');
  await rateLimit('users:' + caller.id, 60, 600);
  const parsed = Body.safeParse(await readJson(req, 1_000_000));
  if (!parsed.success) throw new HttpError(400, zodMessage(parsed.error.issues), 'validation');
  const body = parsed.data;
  const db = adminClient();

  switch (body.action) {
    case 'create': {
      if (body.user.role === 'owner' && caller.role !== 'owner') throw new HttpError(403, 'لا يمكن إنشاء مسؤولة منصة إلا من مسؤولة المنصة');
      const r = await createOne(db, body.user, caller.id);
      await audit(caller.id, 'create_user', 'profiles', r.id, { role: body.user.role });
      return json(req, { ...r, full_name: body.user.full_name, national_id: body.user.national_id }, 201);
    }
    case 'import': {
      const results: { name: string; national_id: string; ok: boolean; code?: string; expires_at?: string; error?: string }[] = [];
      for (const u of body.users) {
        if (u.role === 'owner') { results.push({ name: u.full_name, national_id: u.national_id, ok: false, error: 'لا يمكن استيراد مسؤولة منصة' }); continue; }
        try {
          const r = await createOne(db, u, caller.id);
          results.push({ name: u.full_name, national_id: u.national_id, ok: true, code: r.code, expires_at: r.expires_at });
        } catch (e) {
          results.push({ name: u.full_name, national_id: u.national_id, ok: false, error: (e as Error).message });
        }
      }
      await audit(caller.id, 'import_users', 'profiles', null, { total: body.users.length, created: results.filter((r) => r.ok).length });
      return json(req, { results });
    }
    case 'update': {
      if (body.id === caller.id && ((body.patch.role && body.patch.role !== caller.role) || body.patch.is_active === false)) {
        throw new HttpError(400, 'لا يمكنك تغيير صلاحيتك أو تعطيل حسابك', 'self_lock');
      }
      const { data: target } = await db.from('profiles').select('role').eq('id', body.id).single();
      if ((body.patch.role === 'owner' || target?.role === 'owner') && caller.role !== 'owner') throw new HttpError(403, 'لا يمكن تعديل صلاحية مسؤولة المنصة');
      const patch = Object.fromEntries(Object.entries(body.patch).filter(([, v]) => v !== undefined));
      if ('is_active' in patch) (patch as Record<string, unknown>).status = patch.is_active ? 'active' : 'disabled';
      const { error } = await db.from('profiles').update({ ...patch, updated_by: caller.id }).eq('id', body.id);
      if (error) throw error;
      if (body.patch.is_active === false) {
        await db.from('access_codes').update({ status: 'revoked', revoked_at: new Date().toISOString() }).eq('profile_id', body.id).eq('status', 'active');
        await db.auth.admin.updateUserById(body.id, { ban_duration: '876000h' });
      } else if (body.patch.is_active === true) {
        await db.auth.admin.updateUserById(body.id, { ban_duration: 'none' });
      }
      await audit(caller.id, 'update_user', 'profiles', body.id, { fields: Object.keys(patch) });
      return json(req, { ok: true });
    }
  }
});
