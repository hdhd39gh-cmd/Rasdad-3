// المستخدمون والصلاحيات: إضافة برقم الهوية والصلاحية مع رمز تفعيل، استيراد Excel، تعديل الصلاحية والحالة، رمز جديد عند نسيان كلمة المرور، مصفوفة الصلاحيات
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Users, UserPlus, Upload, KeyRound, Copy, Ban, ShieldCheck, Search, FileSpreadsheet } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { unwrap, toArabicError } from '@/lib/errors';
import { callFunction } from '@/lib/api';
import type { AccessCodeMeta, AppRole, Profile } from '@/lib/types';
import { useAuth } from '@/auth/AuthProvider';
import { P } from '@/lib/permissions';
import { Badge, Button, Card, ErrorState, Field, Input, PageHeader, Select, Spinner, Tabs } from '@/components/ui/ui';
import { Modal, ConfirmDialog } from '@/components/ui/Modal';
import { ImportModal } from '@/components/ImportModal';
import { useToast } from '@/components/ui/Toast';
import { userSchema, type UserForm } from '@/lib/validation';
import { ROLE_LABELS } from '@/lib/constants';
import { formatGregorian } from '@/lib/dates';
import { TEACHER_IMPORT_MAP, exportExcel } from '@/lib/excel';
import { mapUserRows } from '@/lib/importers';

interface IssuedCode { code: string; expires_at: string; full_name: string; national_id?: string }
interface ImportRes { name: string; national_id: string; ok: boolean; code?: string; expires_at?: string; error?: string }

/** نص جاهز للإرسال للموظفة (واتساب أو رسالة) — يُنسخ يدويًا ولا يُرسل تلقائيًا */
function shareText(c: IssuedCode) {
  return `مرحبًا ${c.full_name}\nرابط المنصة: ${window.location.origin}/login#activate\nاختاري «تفعيل الحساب» وأدخلي رقم هويتك ورمز التفعيل: ${c.code}\nثم اختاري كلمة مرور خاصة بك. الرمز صالح حتى ${formatGregorian(c.expires_at)}.`;
}

export default function UsersPage() {
  const { can, profile: me } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();
  const [tab, setTab] = useState<'users' | 'perms'>('users');
  const [search, setSearch] = useState('');
  const [roleF, setRoleF] = useState('');
  const [adding, setAdding] = useState(false);
  const [importing, setImporting] = useState(false);
  const [editing, setEditing] = useState<Profile | null>(null);
  const [issued, setIssued] = useState<IssuedCode | null>(null);
  const [imported, setImported] = useState<ImportRes[] | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<Profile | null>(null);

  const users = useQuery({ queryKey: ['users-admin'], queryFn: async () => unwrap(await supabase.from('profiles').select('*').order('role').order('full_name')) as Profile[] });
  const ids = useQuery({ queryKey: ['user-identities'], enabled: can(P.usersManage), queryFn: async () => new Map((unwrap(await supabase.from('user_identities').select('profile_id, national_id')) as { profile_id: string; national_id: string }[]).map((x) => [x.profile_id, x.national_id])) });
  const codes = useQuery({ queryKey: ['access-codes'], enabled: can(P.codesManage), queryFn: async () => unwrap(await supabase.from('access_codes').select('id, profile_id, code_hint, expires_at, revoked_at, last_used_at, use_count, status, created_at').eq('status', 'active')) as AccessCodeMeta[] });
  const refresh = () => ['users-admin', 'profiles', 'access-codes', 'user-identities'].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));

  const form = useForm<UserForm>({ resolver: zodResolver(userSchema), defaultValues: { role: 'teacher' } });
  const create = useMutation({
    mutationFn: async (v: UserForm) => callFunction<IssuedCode>('manage-users', { action: 'create', user: userSchema.parse(v) }),
    onSuccess: (r) => { toast.success('تمت الإضافة وإنشاء رمز التفعيل'); setAdding(false); form.reset({ role: 'teacher' }); setIssued(r); refresh(); },
    onError: (e) => toast.error(e),
  });
  const update = useMutation({
    mutationFn: async ({ id, patch }: { id: string; patch: Record<string, unknown> }) => callFunction('manage-users', { action: 'update', id, patch }),
    onSuccess: () => { toast.success('تم التحديث'); setEditing(null); refresh(); },
    onError: (e) => toast.error(e),
  });
  const issue = useMutation({
    mutationFn: async (u: Profile) => ({ ...(await callFunction<IssuedCode>('access-codes', { action: 'issue', profile_id: u.id })), national_id: ids.data?.get(u.id) }),
    onSuccess: (r) => { setIssued(r); refresh(); },
    onError: (e) => toast.error(e),
  });
  const revoke = useMutation({
    mutationFn: async (u: Profile) => callFunction('access-codes', { action: 'revoke_all', profile_id: u.id }),
    onSuccess: () => { toast.success('أُلغي رمز التفعيل'); setRevokeTarget(null); refresh(); },
    onError: (e) => toast.error(e),
  });

  const list = (users.data ?? []).filter((u) => (!roleF || u.role === roleF) && (!search || u.full_name.includes(search) || (ids.data?.get(u.id) ?? '').includes(search)));
  const codeOf = (uid: string) => codes.data?.find((c) => c.profile_id === uid);
  const fe = form.formState.errors;

  return (
    <div>
      <PageHeader icon={Users} title="المستخدمون والصلاحيات" description="أضيفي الموظفات برقم الهوية والصلاحية، وأعطي كل واحدة رمز تفعيل تدخل به أول مرة وتختار كلمة مرورها"
        actions={tab === 'users' && can(P.usersManage) && <>
          <Button variant="secondary" icon={Upload} onClick={() => setImporting(true)}>استيراد من Excel</Button>
          <Button icon={UserPlus} onClick={() => setAdding(true)}>إضافة مستخدمة</Button>
        </>} />
      <Tabs value={tab} onChange={setTab} tabs={[{ key: 'users', label: 'المستخدمات', count: users.data?.length }, ...(can(P.usersManage) ? [{ key: 'perms' as const, label: 'مصفوفة الصلاحيات' }] : [])]} />
      {tab === 'perms' ? <PermissionsMatrix /> : users.isError ? <ErrorState message={toArabicError(users.error)} /> : !users.data ? <Spinner /> : (
        <>
          <div className="mb-3 grid gap-2 sm:grid-cols-3">
            <div className="relative sm:col-span-2"><Search className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-stone-400" aria-hidden /><Input className="pr-9" placeholder="بحث بالاسم أو رقم الهوية" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="بحث" /></div>
            <Select value={roleF} onChange={(e) => setRoleF(e.target.value)} aria-label="الصلاحية"><option value="">كل الصلاحيات</option>{Object.entries(ROLE_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>
          </div>
          <div className="overflow-x-auto rounded-2xl bg-white shadow-sm ring-1 ring-stone-200">
            <table className="min-w-full text-sm">
              <thead className="bg-sand-100 text-xs text-brand-900"><tr><th className="p-3 text-start">الاسم</th><th className="p-3 text-start">رقم الهوية</th><th className="p-3 text-start">الصلاحية</th><th className="p-3 text-start">التفعيل</th><th className="p-3 text-start">الحالة</th><th className="p-3"></th></tr></thead>
              <tbody className="divide-y divide-stone-100">{list.map((u) => {
                const c = codeOf(u.id);
                const self = u.id === me?.id;
                return (
                  <tr key={u.id} className={u.is_active ? '' : 'bg-stone-50 text-stone-500'}>
                    <td className="p-3"><p className="font-bold">{u.full_name}</p><p className="text-xs text-stone-500">{u.job_title ?? ''}{u.specialty ? ` • ${u.specialty}` : ''}</p></td>
                    <td className="p-3 font-mono text-xs" dir="ltr">{ids.data?.get(u.id) ?? '—'}</td>
                    <td className="p-3"><Badge tone={u.role === 'owner' ? 'bg-gold-50 text-gold-700 ring-gold-200' : undefined}>{ROLE_LABELS[u.role]}</Badge></td>
                    <td className="p-3 text-xs">
                      {u.activated_at ? <span className="text-emerald-700">مفعّل منذ {formatGregorian(u.activated_at)}</span> : <span className="text-amber-700">بانتظار التفعيل</span>}
                      {c && <span className="block text-stone-500">رمز نشط <b dir="ltr">{c.code_hint}</b> حتى {formatGregorian(c.expires_at)}</span>}
                    </td>
                    <td className="p-3">{u.is_active ? <Badge tone="bg-emerald-50 text-emerald-800 ring-emerald-300">نشط</Badge> : <Badge tone="bg-rose-50 text-rose-800 ring-rose-300">معطل</Badge>}</td>
                    <td className="p-3"><div className="flex flex-wrap justify-end gap-1">
                      {can(P.codesManage) && !self && u.is_active && (u.role !== 'owner' || me?.role === 'owner') && (
                        <Button size="sm" variant="secondary" icon={KeyRound} loading={issue.isPending && issue.variables?.id === u.id} onClick={() => issue.mutate(u)}>{u.activated_at ? 'رمز جديد (نسيان كلمة المرور)' : c ? 'إعادة إصدار الرمز' : 'إصدار رمز تفعيل'}</Button>
                      )}
                      {can(P.codesManage) && c && <Button size="sm" variant="ghost" icon={Ban} onClick={() => setRevokeTarget(u)}>إلغاء الرمز</Button>}
                      {can(P.usersManage) && !self && <Button size="sm" variant="ghost" onClick={() => setEditing(u)}>تعديل الصلاحية</Button>}
                    </div></td>
                  </tr>
                );
              })}</tbody>
            </table>
          </div>
        </>
      )}

      <Modal open={adding} onClose={() => setAdding(false)} title="إضافة مستخدمة" size="lg" footer={<>
        <Button variant="secondary" onClick={() => setAdding(false)}>إلغاء</Button>
        <Button loading={create.isPending} onClick={form.handleSubmit((v) => create.mutate(v))}>إضافة وإنشاء رمز التفعيل</Button>
      </>}>
        <form className="grid gap-4 sm:grid-cols-2" onSubmit={(e) => e.preventDefault()} noValidate>
          <Field label="الاسم الكامل" error={fe.full_name?.message} required>{(p) => <Input {...p} {...form.register('full_name')} />}</Field>
          <Field label="رقم الهوية" error={fe.national_id?.message} required>{(p) => <Input {...p} inputMode="numeric" dir="ltr" maxLength={10} {...form.register('national_id')} />}</Field>
          <Field label="الصلاحية" required hint="تحدد ما تراه وتفعله في المنصة">{(p) => <Select {...p} {...form.register('role')}>
            <option value="teacher">معلمة — برامجها وتقاريرها فقط</option>
            <option value="coordinator">رائدة النشاط — الخطط والبرامج والإسناد والمراجعة</option>
            <option value="supervisor">مشرفة / مراجعة — قراءة وملاحظات</option>
            {me?.role === 'owner' && <option value="owner">مسؤولة منصة — صلاحيات كاملة</option>}
          </Select>}</Field>
          <Field label="المسمى الوظيفي">{(p) => <Input {...p} placeholder="معلمة، وكيلة، ..." {...form.register('job_title')} />}</Field>
          <Field label="التخصص">{(p) => <Input {...p} {...form.register('specialty')} />}</Field>
          <Field label="الجوال" error={fe.phone?.message}>{(p) => <Input {...p} dir="ltr" inputMode="tel" {...form.register('phone')} />}</Field>
          <Field label="الرقم الوظيفي">{(p) => <Input {...p} {...form.register('employee_no')} />}</Field>
        </form>
      </Modal>

      {editing && <EditUserModal user={editing} isOwner={me?.role === 'owner'} onClose={() => setEditing(null)} onSave={(patch) => update.mutate({ id: editing.id, patch })} saving={update.isPending} />}

      <Modal open={!!issued} onClose={() => setIssued(null)} title="رمز التفعيل" size="sm">
        {issued && (
          <div className="space-y-4 text-center">
            <p className="rounded-xl bg-amber-50 p-3 text-sm font-semibold text-amber-900">يظهر هذا الرمز مرة واحدة فقط. أرسليه الآن إلى {issued.full_name}.</p>
            <p dir="ltr" className="select-all rounded-xl bg-brand-50 py-3 font-mono text-3xl font-extrabold tracking-widest text-brand-900">{issued.code}</p>
            {issued.national_id && <p className="text-sm">رقم الهوية: <b dir="ltr">{issued.national_id}</b></p>}
            <div className="flex flex-wrap justify-center gap-2">
              <Button variant="secondary" icon={Copy} onClick={() => navigator.clipboard.writeText(issued.code).then(() => toast.success('تم نسخ الرمز'))}>نسخ الرمز</Button>
              <Button icon={Copy} onClick={() => navigator.clipboard.writeText(shareText(issued)).then(() => toast.success('تم نسخ رسالة التفعيل'))}>نسخ رسالة جاهزة</Button>
            </div>
            <p className="text-xs leading-6 text-stone-500">تدخل الموظفة على المنصة ← «تفعيل الحساب» ← رقم الهوية والرمز ← تختار كلمة مرورها. الرمز صالح حتى {formatGregorian(issued.expires_at)}، وأي رمز سابق أُلغي.</p>
          </div>
        )}
      </Modal>
      <Modal open={!!imported} onClose={() => setImported(null)} title="نتيجة الاستيراد ورموز التفعيل" size="lg" footer={<>
        <Button variant="secondary" icon={FileSpreadsheet} onClick={() => imported && exportExcel('رموز-التفعيل', 'الرموز', [
          { header: 'الاسم', key: 'name', width: 28 }, { header: 'رقم الهوية', key: 'national_id', width: 14 }, { header: 'رمز التفعيل', key: 'code', width: 14 },
          { header: 'صالح حتى', key: 'expires_at', value: (r: ImportRes) => (r.expires_at ? formatGregorian(r.expires_at) : '') }, { header: 'ملاحظة', key: 'error', width: 30 },
        ], imported.map((r, i) => ({ ...r, id: i })), 'رموز تفعيل الحسابات — سرية')}>تنزيل الرموز Excel</Button>
        <Button onClick={() => setImported(null)}>إغلاق</Button>
      </>}>
        <p className="mb-3 rounded-xl bg-amber-50 p-3 text-sm font-semibold text-amber-900">الرموز تظهر مرة واحدة فقط. نزّليها الآن واحفظيها في مكان آمن، ثم أعطي كل موظفة رمزها.</p>
        <table className="w-full text-sm"><thead className="bg-sand-100 text-xs"><tr><th className="p-2 text-start">الاسم</th><th className="p-2 text-start">رقم الهوية</th><th className="p-2 text-start">رمز التفعيل</th></tr></thead>
          <tbody className="divide-y divide-stone-100">{imported?.map((r, i) => <tr key={i}><td className="p-2">{r.name}</td><td className="p-2" dir="ltr">{r.national_id}</td><td className="p-2 font-mono font-bold" dir="ltr">{r.ok ? r.code : <span className="font-sans text-xs font-normal text-rose-700">{r.error}</span>}</td></tr>)}</tbody></table>
      </Modal>
      <ConfirmDialog open={!!revokeTarget} onClose={() => setRevokeTarget(null)} onConfirm={() => revokeTarget && revoke.mutate(revokeTarget)} loading={revoke.isPending} danger title="إلغاء رمز التفعيل" message={`لن تتمكن ${revokeTarget?.full_name} من استخدام الرمز الحالي. كلمة مرورها (إن كانت مفعّلة) تبقى كما هي.`} confirmLabel="إلغاء الرمز" />
      <ImportModal open={importing} onClose={() => setImporting(false)} title="استيراد المستخدمات من Excel" headerMap={TEACHER_IMPORT_MAP} templateHref="/templates/teachers-import-template.xlsx"
        map={mapUserRows} preview={(r) => <span><b>{r.full_name}</b> — <span dir="ltr">{r.national_id}</span> — {ROLE_LABELS[r.role as keyof typeof ROLE_LABELS]}</span>}
        onImport={async (rows) => {
          const res = await callFunction<{ results: ImportRes[] }>('manage-users', { action: 'import', users: rows });
          toast.success(`تمت إضافة ${res.results.filter((r) => r.ok).length} من ${rows.length}`);
          setImported(res.results);
          refresh();
        }} />
    </div>
  );
}

function EditUserModal({ user, isOwner, onClose, onSave, saving }: { user: Profile; isOwner: boolean; onClose: () => void; onSave: (p: Record<string, unknown>) => void; saving: boolean }) {
  const [v, setV] = useState({ full_name: user.full_name, role: user.role as AppRole, is_active: user.is_active, job_title: user.job_title ?? '', specialty: user.specialty ?? '', phone: user.phone ?? '' });
  return (
    <Modal open onClose={onClose} title={`تعديل: ${user.full_name}`} footer={<>
      <Button variant="secondary" onClick={onClose}>إلغاء</Button>
      <Button loading={saving} onClick={() => onSave({ ...v, phone: v.phone || '' })}>حفظ</Button>
    </>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="الاسم">{(p) => <Input {...p} value={v.full_name} onChange={(e) => setV({ ...v, full_name: e.target.value })} />}</Field>
        <Field label="الدور">{(p) => <Select {...p} value={v.role} disabled={user.role === 'owner' && !isOwner} onChange={(e) => setV({ ...v, role: e.target.value as AppRole })}>{Object.entries(ROLE_LABELS).filter(([k]) => k !== 'owner' || isOwner).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>}</Field>
        <Field label="المسمى الوظيفي">{(p) => <Input {...p} value={v.job_title} onChange={(e) => setV({ ...v, job_title: e.target.value })} />}</Field>
        <Field label="التخصص">{(p) => <Input {...p} value={v.specialty} onChange={(e) => setV({ ...v, specialty: e.target.value })} />}</Field>
        <Field label="الجوال">{(p) => <Input {...p} dir="ltr" value={v.phone} onChange={(e) => setV({ ...v, phone: e.target.value })} />}</Field>
        <label className="flex items-center gap-2 self-end rounded-xl bg-sand-50 px-3 py-2.5 text-sm"><input type="checkbox" className="accent-brand-700" checked={v.is_active} onChange={(e) => setV({ ...v, is_active: e.target.checked })} />الحساب مفعل</label>
      </div>
      {!v.is_active && user.is_active && <p className="mt-3 rounded-xl bg-rose-50 p-3 text-xs text-rose-800">تعطيل الحساب يلغي رمز التفعيل ويمنع الدخول فورًا.</p>}
    </Modal>
  );
}

function PermissionsMatrix() {
  const toast = useToast();
  const qc = useQueryClient();
  const perms = useQuery({ queryKey: ['permissions'], queryFn: async () => unwrap(await supabase.from('permissions').select('*').order('category')) as { key: string; name_ar: string; category: string }[] });
  const rp = useQuery({ queryKey: ['role_permissions'], queryFn: async () => unwrap(await supabase.from('role_permissions').select('role_key, permission_key')) as { role_key: AppRole; permission_key: string }[] });
  const [pending, setPending] = useState<string | null>(null);
  const toggle = useMutation({
    mutationFn: async ({ role, perm, on }: { role: AppRole; perm: string; on: boolean }) => {
      setPending(`${role}:${perm}`);
      unwrap(on ? await supabase.from('role_permissions').insert({ role_key: role, permission_key: perm }) : await supabase.from('role_permissions').delete().eq('role_key', role).eq('permission_key', perm));
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['role_permissions'] }),
    onError: (e) => toast.error(e),
    onSettled: () => setPending(null),
  });
  if (!perms.data || !rp.data) return <Spinner />;
  const has = (r: AppRole, p: string) => rp.data!.some((x) => x.role_key === r && x.permission_key === p);
  const roles: AppRole[] = ['owner', 'coordinator', 'supervisor', 'teacher'];
  return (
    <Card title={<span className="flex items-center gap-2"><ShieldCheck className="size-4" />صلاحيات الأدوار</span>}>
      <p className="mb-3 text-xs text-stone-500">تُطبق الصلاحيات فعليًا في قاعدة البيانات (RLS) والخادم. صلاحيات المديرة (المالك) ثابتة لحماية النظام.</p>
      <div className="overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead className="bg-sand-100 text-xs"><tr><th className="p-2 text-start">الصلاحية</th>{roles.map((r) => <th key={r} className="p-2">{ROLE_LABELS[r]}</th>)}</tr></thead>
          <tbody className="divide-y divide-stone-100">{perms.data.map((p) => (
            <tr key={p.key}><td className="p-2"><b>{p.name_ar}</b><span className="block text-[11px] text-stone-400">{p.category}</span></td>
              {roles.map((r) => <td key={r} className="p-2 text-center">
                <input type="checkbox" className="size-4 accent-brand-700" checked={has(r, p.key)} disabled={r === 'owner' || pending === `${r}:${p.key}`}
                  aria-label={`${p.name_ar} — ${ROLE_LABELS[r]}`} onChange={(e) => toggle.mutate({ role: r, perm: p.key, on: e.target.checked })} />
              </td>)}
            </tr>
          ))}</tbody>
        </table>
      </div>
    </Card>
  );
}
