// المستخدمون والصلاحيات: إضافة فردية أو استيراد Excel، تعديل الدور والحالة، رموز الدخول (إصدار/تدوير/إلغاء)، مصفوفة الصلاحيات
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Users, UserPlus, Upload, KeyRound, Copy, Ban, ShieldCheck, Search } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { unwrap, toArabicError } from '@/lib/errors';
import { callFunction } from '@/lib/api';
import type { AccessCodeMeta, AppRole, Profile } from '@/lib/types';
import { useAuth } from '@/auth/AuthProvider';
import { P } from '@/lib/permissions';
import { Badge, Button, Card, ErrorState, Field, Input, PageHeader, Select, Spinner, Tabs } from '@/components/ui/ui';
import { Modal, ConfirmDialog } from '@/components/ui/Modal';
import { ImportModal } from '@/components/ImportModal';
import { QrCode } from '@/components/ui/QrCode';
import { useToast } from '@/components/ui/Toast';
import { userSchema, type UserForm } from '@/lib/validation';
import { ROLE_LABELS } from '@/lib/constants';
import { formatDateTime, formatGregorian } from '@/lib/dates';
import { TEACHER_IMPORT_MAP } from '@/lib/excel';
import { mapUserRows } from '@/lib/importers';

interface IssuedCode { code: string; link: string | null; expires_at: string; full_name: string }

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
  const [revokeTarget, setRevokeTarget] = useState<Profile | null>(null);
  const [pwd, setPwd] = useState<{ user: Profile; value: string } | null>(null);

  const users = useQuery({ queryKey: ['users-admin'], queryFn: async () => unwrap(await supabase.from('profiles').select('*').order('role').order('full_name')) as Profile[] });
  const codes = useQuery({ queryKey: ['access-codes'], enabled: can(P.codesManage), queryFn: async () => unwrap(await supabase.from('access_codes').select('id, profile_id, code_hint, expires_at, revoked_at, last_used_at, use_count, status, created_at').eq('status', 'active')) as AccessCodeMeta[] });
  const refresh = () => { qc.invalidateQueries({ queryKey: ['users-admin'] }); qc.invalidateQueries({ queryKey: ['profiles'] }); qc.invalidateQueries({ queryKey: ['access-codes'] }); };

  const form = useForm<UserForm>({ resolver: zodResolver(userSchema), defaultValues: { role: 'teacher' } });
  const create = useMutation({
    mutationFn: async (v: UserForm) => callFunction('manage-users', { action: 'create', user: v }),
    onSuccess: () => { toast.success('تمت إضافة المستخدمة'); setAdding(false); form.reset({ role: 'teacher' }); refresh(); },
    onError: (e) => toast.error(e),
  });
  const update = useMutation({
    mutationFn: async ({ id, patch }: { id: string; patch: Record<string, unknown> }) => callFunction('manage-users', { action: 'update', id, patch }),
    onSuccess: () => { toast.success('تم التحديث'); setEditing(null); refresh(); },
    onError: (e) => toast.error(e),
  });
  const resetPwd = useMutation({
    mutationFn: async () => callFunction('manage-users', { action: 'reset_password', id: pwd!.user.id, password: pwd!.value }),
    onSuccess: () => { toast.success('تم تغيير كلمة المرور'); setPwd(null); },
    onError: (e) => toast.error(e),
  });
  const issue = useMutation({
    mutationFn: async (u: Profile) => callFunction<IssuedCode>('access-codes', { action: 'issue', profile_id: u.id }),
    onSuccess: (r) => { setIssued(r); refresh(); },
    onError: (e) => toast.error(e),
  });
  const revoke = useMutation({
    mutationFn: async (u: Profile) => callFunction('access-codes', { action: 'revoke_all', profile_id: u.id }),
    onSuccess: () => { toast.success('أُلغيت رموز الدخول'); setRevokeTarget(null); refresh(); },
    onError: (e) => toast.error(e),
  });

  const list = (users.data ?? []).filter((u) => (!roleF || u.role === roleF) && (!search || u.full_name.includes(search) || (u.email ?? '').includes(search)));
  const codeOf = (uid: string) => codes.data?.find((c) => c.profile_id === uid);
  const fe = form.formState.errors;

  return (
    <div>
      <PageHeader icon={Users} title="المستخدمون والصلاحيات" description="إضافة المعلمات ورائدة النشاط والمشرفات وإدارة رموز الدخول والصلاحيات"
        actions={tab === 'users' && can(P.usersManage) && <>
          <Button variant="secondary" icon={Upload} onClick={() => setImporting(true)}>استيراد معلمات (Excel)</Button>
          <Button icon={UserPlus} onClick={() => setAdding(true)}>إضافة مستخدمة</Button>
        </>} />
      <Tabs value={tab} onChange={setTab} tabs={[{ key: 'users', label: 'المستخدمات', count: users.data?.length }, ...(can(P.usersManage) ? [{ key: 'perms' as const, label: 'مصفوفة الصلاحيات' }] : [])]} />
      {tab === 'perms' ? <PermissionsMatrix /> : users.isError ? <ErrorState message={toArabicError(users.error)} /> : !users.data ? <Spinner /> : (
        <>
          <div className="mb-3 grid gap-2 sm:grid-cols-3">
            <div className="relative sm:col-span-2"><Search className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-stone-400" aria-hidden /><Input className="pr-9" placeholder="بحث بالاسم أو البريد" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="بحث" /></div>
            <Select value={roleF} onChange={(e) => setRoleF(e.target.value)} aria-label="الدور"><option value="">كل الأدوار</option>{Object.entries(ROLE_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>
          </div>
          <div className="overflow-x-auto rounded-2xl bg-white shadow-sm ring-1 ring-stone-200">
            <table className="min-w-full text-sm">
              <thead className="bg-sand-100 text-xs text-brand-900"><tr><th className="p-3 text-start">الاسم</th><th className="p-3 text-start">الدور</th><th className="hidden p-3 text-start md:table-cell">التواصل</th><th className="p-3 text-start">رمز الدخول</th><th className="p-3 text-start">الحالة</th><th className="p-3"></th></tr></thead>
              <tbody className="divide-y divide-stone-100">{list.map((u) => {
                const c = codeOf(u.id);
                return (
                  <tr key={u.id} className={u.is_active ? '' : 'bg-stone-50 text-stone-500'}>
                    <td className="p-3"><p className="font-bold">{u.full_name}</p><p className="text-xs text-stone-500">{u.job_title ?? ''}{u.specialty ? ` • ${u.specialty}` : ''}</p></td>
                    <td className="p-3"><Badge tone={u.role === 'owner' ? 'bg-gold-50 text-gold-700 ring-gold-200' : undefined}>{ROLE_LABELS[u.role]}</Badge></td>
                    <td className="hidden p-3 text-xs md:table-cell" dir="ltr">{u.email ?? ''}<br />{u.phone ?? ''}</td>
                    <td className="p-3 text-xs">{u.role === 'owner' ? '—' : c ? <span>نشط <b dir="ltr">{c.code_hint}</b><br />حتى {formatGregorian(c.expires_at)}{c.last_used_at && <><br />آخر استخدام {formatDateTime(c.last_used_at)}</>}</span> : <span className="text-stone-400">لا يوجد</span>}</td>
                    <td className="p-3">{u.is_active ? <Badge tone="bg-emerald-50 text-emerald-800 ring-emerald-300">مفعل</Badge> : <Badge tone="bg-rose-50 text-rose-800 ring-rose-300">معطل</Badge>}</td>
                    <td className="p-3"><div className="flex flex-wrap justify-end gap-1">
                      {can(P.codesManage) && u.role !== 'owner' && u.is_active && <Button size="sm" variant="secondary" icon={KeyRound} loading={issue.isPending && issue.variables?.id === u.id} onClick={() => issue.mutate(u)}>{c ? 'تدوير الرمز' : 'إصدار رمز'}</Button>}
                      {can(P.codesManage) && c && <Button size="sm" variant="ghost" icon={Ban} onClick={() => setRevokeTarget(u)}>إلغاء الرمز</Button>}
                      {can(P.usersManage) && u.id !== me?.id && <Button size="sm" variant="ghost" onClick={() => setEditing(u)}>تعديل</Button>}
                      {can(P.usersManage) && u.email && <Button size="sm" variant="ghost" onClick={() => setPwd({ user: u, value: '' })}>كلمة المرور</Button>}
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
        <Button loading={create.isPending} onClick={form.handleSubmit((v) => create.mutate(v))}>إضافة</Button>
      </>}>
        <form className="grid gap-4 sm:grid-cols-2" onSubmit={(e) => e.preventDefault()} noValidate>
          <Field label="الاسم الكامل" error={fe.full_name?.message} required>{(p) => <Input {...p} {...form.register('full_name')} />}</Field>
          <Field label="الدور" required>{(p) => <Select {...p} {...form.register('role')}><option value="teacher">معلمة</option><option value="coordinator">رائدة النشاط</option><option value="supervisor">مشرفة / مراجعة</option></Select>}</Field>
          <Field label="البريد الإلكتروني" hint="مطلوب للأدوار الإدارية؛ اختياري للمعلمة (تدخل برمز)" error={fe.email?.message}>{(p) => <Input {...p} type="email" dir="ltr" {...form.register('email')} />}</Field>
          <Field label="كلمة المرور" hint="للأدوار الإدارية فقط (10 أحرف على الأقل)" error={fe.password?.message}>{(p) => <Input {...p} type="password" dir="ltr" autoComplete="new-password" {...form.register('password')} />}</Field>
          <Field label="الجوال" error={fe.phone?.message}>{(p) => <Input {...p} dir="ltr" inputMode="tel" {...form.register('phone')} />}</Field>
          <Field label="المسمى الوظيفي">{(p) => <Input {...p} {...form.register('job_title')} />}</Field>
          <Field label="التخصص">{(p) => <Input {...p} {...form.register('specialty')} />}</Field>
          <Field label="الرقم الوظيفي">{(p) => <Input {...p} {...form.register('employee_no')} />}</Field>
        </form>
      </Modal>

      {editing && <EditUserModal user={editing} onClose={() => setEditing(null)} onSave={(patch) => update.mutate({ id: editing.id, patch })} saving={update.isPending} />}

      <Modal open={!!issued} onClose={() => setIssued(null)} title="رمز الدخول الجديد" size="sm">
        {issued && (
          <div className="space-y-4 text-center">
            <p className="rounded-xl bg-amber-50 p-3 text-sm font-semibold text-amber-900">يظهر هذا الرمز مرة واحدة فقط. انسخيه أو شاركي الرابط الآن مع {issued.full_name}.</p>
            <p dir="ltr" className="select-all rounded-xl bg-brand-50 py-3 font-mono text-2xl font-extrabold tracking-widest text-brand-900">{issued.code}</p>
            <Button variant="secondary" icon={Copy} onClick={() => navigator.clipboard.writeText(issued.code).then(() => toast.success('تم نسخ الرمز'))}>نسخ الرمز</Button>
            {issued.link && (<>
              <div className="flex justify-center"><QrCode value={issued.link} size={150} /></div>
              <div className="flex gap-2"><Input readOnly dir="ltr" value={issued.link} className="text-xs" aria-label="الرابط الخاص" />
                <Button variant="secondary" icon={Copy} aria-label="نسخ الرابط" onClick={() => navigator.clipboard.writeText(issued.link!).then(() => toast.success('تم نسخ الرابط الخاص'))} /></div>
            </>)}
            <p className="text-xs text-stone-500">صالح حتى {formatGregorian(issued.expires_at)}. أي رمز سابق لهذه المستخدمة أُلغي تلقائيًا.</p>
          </div>
        )}
      </Modal>
      <ConfirmDialog open={!!revokeTarget} onClose={() => setRevokeTarget(null)} onConfirm={() => revokeTarget && revoke.mutate(revokeTarget)} loading={revoke.isPending} danger title="إلغاء رمز الدخول" message={`لن تتمكن ${revokeTarget?.full_name} من الدخول بالرمز الحالي أو رابطها الخاص.`} confirmLabel="إلغاء الرمز" />
      <Modal open={!!pwd} onClose={() => setPwd(null)} title={`تغيير كلمة مرور: ${pwd?.user.full_name ?? ''}`} size="sm" footer={<>
        <Button variant="secondary" onClick={() => setPwd(null)}>إلغاء</Button>
        <Button loading={resetPwd.isPending} disabled={(pwd?.value.length ?? 0) < 10} onClick={() => resetPwd.mutate()}>حفظ</Button>
      </>}>
        <Field label="كلمة المرور الجديدة" hint="10 أحرف على الأقل">{(p) => <Input {...p} type="password" dir="ltr" autoComplete="new-password" value={pwd?.value ?? ''} onChange={(e) => pwd && setPwd({ ...pwd, value: e.target.value })} />}</Field>
      </Modal>
      <ImportModal open={importing} onClose={() => setImporting(false)} title="استيراد المعلمات من Excel" headerMap={TEACHER_IMPORT_MAP} templateHref="/templates/teachers-import-template.xlsx"
        map={mapUserRows} preview={(r) => <span><b>{r.full_name}</b> — {r.specialty || r.job_title}</span>}
        onImport={async (rows) => {
          const res = await callFunction<{ results: { name: string; ok: boolean; error?: string }[] }>('manage-users', { action: 'import', users: rows });
          const ok = res.results.filter((r) => r.ok).length;
          toast.success(`تمت إضافة ${ok} من ${rows.length}`);
          res.results.filter((r) => !r.ok).slice(0, 5).forEach((r) => toast.error(r.error ?? r.name));
          refresh();
        }} />
    </div>
  );
}

function EditUserModal({ user, onClose, onSave, saving }: { user: Profile; onClose: () => void; onSave: (p: Record<string, unknown>) => void; saving: boolean }) {
  const [v, setV] = useState({ full_name: user.full_name, role: user.role as AppRole, is_active: user.is_active, job_title: user.job_title ?? '', specialty: user.specialty ?? '', phone: user.phone ?? '' });
  return (
    <Modal open onClose={onClose} title={`تعديل: ${user.full_name}`} footer={<>
      <Button variant="secondary" onClick={onClose}>إلغاء</Button>
      <Button loading={saving} onClick={() => onSave({ ...v, phone: v.phone || '' })}>حفظ</Button>
    </>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="الاسم">{(p) => <Input {...p} value={v.full_name} onChange={(e) => setV({ ...v, full_name: e.target.value })} />}</Field>
        <Field label="الدور">{(p) => <Select {...p} value={v.role} disabled={user.role === 'owner'} onChange={(e) => setV({ ...v, role: e.target.value as AppRole })}>{Object.entries(ROLE_LABELS).filter(([k]) => k !== 'owner' || user.role === 'owner').map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>}</Field>
        <Field label="المسمى الوظيفي">{(p) => <Input {...p} value={v.job_title} onChange={(e) => setV({ ...v, job_title: e.target.value })} />}</Field>
        <Field label="التخصص">{(p) => <Input {...p} value={v.specialty} onChange={(e) => setV({ ...v, specialty: e.target.value })} />}</Field>
        <Field label="الجوال">{(p) => <Input {...p} dir="ltr" value={v.phone} onChange={(e) => setV({ ...v, phone: e.target.value })} />}</Field>
        <label className="flex items-center gap-2 self-end rounded-xl bg-sand-50 px-3 py-2.5 text-sm"><input type="checkbox" className="accent-brand-700" checked={v.is_active} onChange={(e) => setV({ ...v, is_active: e.target.checked })} />الحساب مفعل</label>
      </div>
      {!v.is_active && user.is_active && <p className="mt-3 rounded-xl bg-rose-50 p-3 text-xs text-rose-800">تعطيل الحساب يلغي رموز الدخول ويمنع الوصول فورًا.</p>}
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
