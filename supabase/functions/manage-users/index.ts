// إدارة المستخدمات: إنشاء فردي، استيراد جماعي من Excel، تعديل الدور/الحالة، إعادة تعيين كلمة المرور.
// متاحة فقط لمن تملك صلاحية users.manage (المديرة افتراضيًا).
import { z } from 'npm:zod@4.6.7';
import { handler, json, readJson, HttpError, zodMessage } from '../_shared/http.ts';
import { adminClient, getCaller, requirePerm, rateLimit, audit } from '../_shared/supabase.ts';

const Role = z.enum(['owner', 'coordinator', 'teacher', 'supervisor']);
const phone = z.string().trim().regex(/^[0-9+ ]{7,20}$/, 'رقم جوال غير صحيح').optional().or(z.literal('').transform(() => undefined));
const UserFields = z.object({
  full_name: z.string().trim().min(3, 'الاسم قصير').max(120),
  role: Role.default('teacher'),
  email: z.email('بريد غير صحيح').max(254).optional().or(z.literal('').transform(() => undefined)),
  password: z.string().min(10, 'كلمة المرور 10 أحرف على الأقل').max(128).optional().or(z.literal('').transform(() => undefined)),
  phone,
  job_title: z.string().trim().max(120).optional(),
  specialty: z.string().trim().max(120).optional(),
  employee_no: z.string().trim().max(30).optional().or(z.literal('').transform(() => undefined)),
});

const Body = z.discriminatedUnion('action', [
  z.object({ action: z.literal('create'), user: UserFields }),
  z.object({ action: z.literal('import'), users: z.array(UserFields).min(1).max(300) }),
  z.object({
    action: z.literal('update'), id: z.uuid(),
    patch: z.object({ role: Role.optional(), is_active: z.boolean().optional(), full_name: z.string().trim().min(3).max(120).optional(),
      job_title: z.string().trim().max(120).optional(), specialty: z.string().trim().max(120).optional(), phone }),
  }),
  z.object({ action: z.literal('reset_password'), id: z.uuid(), password: z.string().min(10).max(128) }),
]);

function syntheticEmail(): string {
  const domain = Deno.env.get('STAFF_EMAIL_DOMAIN') || 'staff.school.invalid';
  return `u-${crypto.randomUUID()}@${domain}`;
}

async function createOne(db: ReturnType<typeof adminClient>, u: z.infer<typeof UserFields>, actor: string) {
  // الأدوار الإدارية تحتاج بريدًا وكلمة مرور؛ المعلمة يمكن أن تدخل برمز فقط
  if (u.role !== 'teacher' && (!u.email || !u.password)) {
    throw new HttpError(400, `«${u.full_name}»: الأدوار الإدارية تتطلب بريدًا وكلمة مرور`, 'validation');
  }
  const email = (u.email ?? syntheticEmail()).toLowerCase();
  const password = u.password ?? crypto.randomUUID() + crypto.randomUUID(); // كلمة مرور عشوائية غير معروفة لمن تدخل بالرمز
  const { data, error } = await db.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: u.full_name } });
  if (error || !data.user) {
    const msg = /already|exists|registered/i.test(error?.message ?? '') ? 'البريد مستخدم مسبقًا' : 'تعذر إنشاء الحساب';
    throw new HttpError(400, `«${u.full_name}»: ${msg}`, 'create_failed');
  }
  const { error: pErr } = await db.from('profiles').insert({
    id: data.user.id, full_name: u.full_name, role: u.role, email: u.email?.toLowerCase() ?? null, phone: u.phone ?? null,
    job_title: u.job_title ?? null, specialty: u.specialty ?? null, employee_no: u.employee_no ?? null, created_by: actor,
  });
  if (pErr) {
    await db.auth.admin.deleteUser(data.user.id);
    throw new HttpError(400, `«${u.full_name}»: ${pErr.code === '23505' ? 'الرقم الوظيفي مكرر' : 'بيانات غير صالحة'}`, 'create_failed');
  }
  return data.user.id;
}

Deno.serve(handler(async (req) => {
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
      if (body.user.role === 'owner' && caller.role !== 'owner') throw new HttpError(403, 'لا يمكن إنشاء مالك إلا من المالك');
      const id = await createOne(db, body.user, caller.id);
      await audit(caller.id, 'create_user', 'profiles', id, { role: body.user.role });
      return json(req, { id }, 201);
    }
    case 'import': {
      const results: { name: string; ok: boolean; id?: string; error?: string }[] = [];
      for (const u of body.users) {
        if (u.role === 'owner') { results.push({ name: u.full_name, ok: false, error: 'لا يمكن استيراد حساب مالك' }); continue; }
        try {
          const id = await createOne(db, u, caller.id);
          results.push({ name: u.full_name, ok: true, id });
        } catch (e) {
          results.push({ name: u.full_name, ok: false, error: (e as Error).message });
        }
      }
      await audit(caller.id, 'import_users', 'profiles', null, { total: body.users.length, created: results.filter((r) => r.ok).length });
      return json(req, { results });
    }
    case 'update': {
      if (body.id === caller.id && (body.patch.role && body.patch.role !== 'owner' || body.patch.is_active === false)) {
        throw new HttpError(400, 'لا يمكنك تخفيض دورك أو تعطيل حسابك', 'self_lock');
      }
      if (body.patch.role === 'owner' && caller.role !== 'owner') throw new HttpError(403, 'لا يمكن منح دور المالك');
      const patch = Object.fromEntries(Object.entries(body.patch).filter(([, v]) => v !== undefined));
      if ('is_active' in patch) (patch as any).status = patch.is_active ? 'active' : 'disabled';
      const { error } = await db.from('profiles').update({ ...patch, updated_by: caller.id }).eq('id', body.id);
      if (error) throw error;
      if (body.patch.is_active === false) {
        // إنهاء الجلسات وإلغاء الرموز فورًا
        await db.from('access_codes').update({ status: 'revoked', revoked_at: new Date().toISOString() }).eq('profile_id', body.id).eq('status', 'active');
        await db.auth.admin.updateUserById(body.id, { ban_duration: '876000h' });
      } else if (body.patch.is_active === true) {
        await db.auth.admin.updateUserById(body.id, { ban_duration: 'none' });
      }
      await audit(caller.id, 'update_user', 'profiles', body.id, { fields: Object.keys(patch) });
      return json(req, { ok: true });
    }
    case 'reset_password': {
      const { data: target } = await db.from('profiles').select('role, email').eq('id', body.id).single();
      if (!target?.email) throw new HttpError(400, 'هذه المستخدمة تدخل برمز فقط؛ استخدمي إصدار رمز جديد', 'no_email');
      if (target.role === 'owner' && body.id !== caller.id) throw new HttpError(403, 'لا يمكن تغيير كلمة مرور مالك آخر');
      const { error } = await db.auth.admin.updateUserById(body.id, { password: body.password });
      if (error) throw new HttpError(400, 'تعذر تغيير كلمة المرور', 'reset_failed');
      await audit(caller.id, 'reset_password', 'profiles', body.id, {});
      return json(req, { ok: true });
    }
  }
}));
