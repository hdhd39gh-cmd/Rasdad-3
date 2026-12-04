// الإعدادات والنسخ الاحتياطي: بيانات المدرسة، الشعارات، الفصول، المجالات، السياسات، المسميات، PDF، التصدير
import { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Settings, Save, DatabaseBackup, Plus, FileSpreadsheet } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { unwrap } from '@/lib/errors';
import { callFunction } from '@/lib/api';
import type { Field as FieldT, SchoolSettings, Term, ProgramRow, ReportRow } from '@/lib/types';
import { useAuth } from '@/auth/AuthProvider';
import { P } from '@/lib/permissions';
import { Button, Card, Field, Input, PageHeader, Select, Spinner, Tabs, Badge } from '@/components/ui/ui';
import { FileUploader, type ReadyFile } from '@/components/ui/FileUploader';
import { SignedImage } from '@/components/ui/SignedImage';
import { useToast } from '@/components/ui/Toast';
import { useFields, useSettings, useTerms } from '@/hooks/useLookups';
import { uploadFile } from '@/lib/storage';
import { STATUS_LABELS, PROGRAM_TYPE_LABELS } from '@/lib/constants';
import { downloadBlob, exportExcel } from '@/lib/excel';
import { plainText } from '@/lib/sanitize';
import { formatGregorian, todayISO } from '@/lib/dates';

type Tab = 'school' | 'branding' | 'terms' | 'fields' | 'policies' | 'labels' | 'pdf' | 'backup';

export default function SettingsPage() {
  const { can } = useAuth();
  const settings = useSettings();
  const toast = useToast();
  const qc = useQueryClient();
  const [tab, setTab] = useState<Tab>(can(P.settingsManage) ? 'school' : 'backup');
  const [s, setS] = useState<SchoolSettings | null>(null);
  useEffect(() => { if (settings.data) setS(settings.data); }, [settings.data]);

  const save = useMutation({
    mutationFn: async (patch: Partial<SchoolSettings>) => unwrap(await supabase.from('school_settings').update(patch).eq('id', 1)),
    onSuccess: () => { toast.success('تم حفظ الإعدادات'); qc.invalidateQueries({ queryKey: ['settings'] }); qc.invalidateQueries({ queryKey: ['public-branding'] }); },
    onError: (e) => toast.error(e),
  });
  if (!s) return <Spinner />;
  const txt = (k: keyof SchoolSettings) => ({ value: (s[k] as string) ?? '', onChange: (e: React.ChangeEvent<HTMLInputElement>) => setS({ ...s, [k]: e.target.value }) });
  const num = (k: keyof SchoolSettings) => ({ type: 'number', value: String(s[k] ?? ''), onChange: (e: React.ChangeEvent<HTMLInputElement>) => setS({ ...s, [k]: Number(e.target.value) }) });
  const manage = can(P.settingsManage);
  const tabs: { key: Tab; label: string }[] = [
    ...(manage ? [{ key: 'school' as Tab, label: 'بيانات المدرسة' }, { key: 'branding' as Tab, label: 'الشعارات والهوية' }, { key: 'terms' as Tab, label: 'الأعوام والفصول' },
      { key: 'fields' as Tab, label: 'مجالات النشاط' }, { key: 'policies' as Tab, label: 'الأمان والمرفقات' }, { key: 'labels' as Tab, label: 'قوالب المسميات' }, { key: 'pdf' as Tab, label: 'إعدادات PDF' }] : []),
    ...(can(P.backupExport) ? [{ key: 'backup' as Tab, label: 'النسخ الاحتياطي والتصدير' }] : []),
  ];
  const saveBtn = (patch: Partial<SchoolSettings>) => <Button className="mt-4" icon={Save} loading={save.isPending} onClick={() => save.mutate(patch)}>حفظ</Button>;

  return (
    <div>
      <PageHeader icon={Settings} title="الإعدادات والنسخ الاحتياطي" description="كل المسميات والبيانات قابلة للتعديل من هنا دون تعديل الكود" />
      <Tabs value={tab} onChange={setTab} tabs={tabs} />
      {tab === 'school' && (
        <Card>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="اسم المنصة">{(p) => <Input {...p} {...txt('platform_name')} maxLength={120} />}</Field>
            <Field label="اسم المدرسة">{(p) => <Input {...p} {...txt('school_name')} maxLength={200} />}</Field>
            <Field label="إدارة التعليم">{(p) => <Input {...p} {...txt('education_admin')} maxLength={200} />}</Field>
            <Field label="المرحلة">{(p) => <Input {...p} {...txt('stage')} />}</Field>
            <Field label="نوع المدرسة">{(p) => <Input {...p} {...txt('school_type')} />}</Field>
            <Field label="اسم مديرة المدرسة">{(p) => <Input {...p} {...txt('principal_name')} />}</Field>
            <Field label="اسم رائدة النشاط">{(p) => <Input {...p} {...txt('coordinator_name')} />}</Field>
          </div>
          {saveBtn({ platform_name: plainText(s.platform_name), school_name: plainText(s.school_name), education_admin: plainText(s.education_admin), stage: plainText(s.stage), school_type: plainText(s.school_type), principal_name: plainText(s.principal_name) || null, coordinator_name: plainText(s.coordinator_name) || null })}
        </Card>
      )}
      {tab === 'branding' && <Branding s={s} onSave={(patch) => save.mutate(patch)} setS={setS} saving={save.isPending} />}
      {tab === 'terms' && <Terms currentId={s.current_term_id} onCurrent={(id) => save.mutate({ current_term_id: id })} />}
      {tab === 'fields' && <Fields />}
      {tab === 'policies' && (
        <Card>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Field label="الحد الأقصى للمرفق (م.ب)" hint="1 – 50">{(p) => <Input {...p} {...num('max_upload_mb')} min={1} max={50} />}</Field>
            <Field label="الحد الأقصى للفيديو (م.ب)" hint="1 – 200">{(p) => <Input {...p} {...num('max_video_mb')} min={1} max={200} />}</Field>
            <Field label="مدة الجلسة بدون نشاط (دقيقة)" hint="15 – 43200">{(p) => <Input {...p} {...num('session_timeout_minutes')} min={15} />}</Field>
            <Field label="عدد المحاولات قبل القفل" hint="3 – 20">{(p) => <Input {...p} {...num('max_login_attempts')} min={3} max={20} />}</Field>
            <Field label="مدة القفل الأولى (دقيقة)" hint="تتضاعف مع تكرار الفشل حتى 24 ساعة">{(p) => <Input {...p} {...num('lockout_base_minutes')} min={1} />}</Field>
            <Field label="صلاحية رمز الدخول (يوم)">{(p) => <Input {...p} {...num('access_code_valid_days')} min={1} max={365} />}</Field>
            <Field label="التذكير قبل موعد التقرير (يوم)">{(p) => <Input {...p} {...num('report_reminder_days')} min={1} max={30} />}</Field>
          </div>
          {saveBtn({ max_upload_mb: s.max_upload_mb, max_video_mb: s.max_video_mb, session_timeout_minutes: s.session_timeout_minutes, max_login_attempts: s.max_login_attempts, lockout_base_minutes: s.lockout_base_minutes, access_code_valid_days: s.access_code_valid_days, report_reminder_days: s.report_reminder_days })}
          <p className="mt-3 text-xs text-stone-500">ملاحظة: الحد الأقصى المطلق للملفات تفرضه إعدادات Buckets في Supabase أيضًا.</p>
        </Card>
      )}
      {tab === 'labels' && (
        <Card title="مسميات الحالات وأنواع البرامج">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {Object.entries(STATUS_LABELS).filter(([k]) => !['none', 'unassigned'].includes(k)).map(([k, def]) => (
              <Field key={k} label={`حالة: ${def}`}>{(p) => <Input {...p} placeholder={def} value={s.status_labels?.[k] ?? ''} maxLength={40} onChange={(e) => setS({ ...s, status_labels: { ...s.status_labels, [k]: e.target.value } })} />}</Field>
            ))}
          </div>
          <h3 className="mt-6 mb-2 text-sm font-bold">أنواع البرامج</h3>
          <div className="grid gap-3 sm:grid-cols-3">
            {Object.entries(PROGRAM_TYPE_LABELS).map(([k, def]) => (
              <Field key={k} label={def}>{(p) => <Input {...p} value={s.program_types.find((t) => t.key === k)?.label ?? def} maxLength={40}
                onChange={(e) => setS({ ...s, program_types: Object.keys(PROGRAM_TYPE_LABELS).map((key) => ({ key: key as never, label: key === k ? e.target.value : s.program_types.find((t) => t.key === key)?.label ?? PROGRAM_TYPE_LABELS[key as keyof typeof PROGRAM_TYPE_LABELS] })) })} />}</Field>
            ))}
          </div>
          {saveBtn({ status_labels: Object.fromEntries(Object.entries(s.status_labels ?? {}).map(([k, v]) => [k, plainText(v)]).filter(([, v]) => v)), program_types: s.program_types.map((t) => ({ key: t.key, label: plainText(t.label) || PROGRAM_TYPE_LABELS[t.key] })) })}
        </Card>
      )}
      {tab === 'pdf' && (
        <Card>
          <div className="space-y-3">
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="accent-brand-700" checked={s.pdf_show_stamp} onChange={(e) => setS({ ...s, pdf_show_stamp: e.target.checked })} />إظهار ختم المدرسة في التقارير المعتمدة</label>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="accent-brand-700" checked={s.pdf_show_qr} onChange={(e) => setS({ ...s, pdf_show_qr: e.target.checked })} />إظهار رمز QR للتحقق</label>
            <Field label="نص تذييل التقرير">{(p) => <Input {...p} {...txt('pdf_footer_text')} maxLength={300} />}</Field>
          </div>
          {saveBtn({ pdf_show_stamp: s.pdf_show_stamp, pdf_show_qr: s.pdf_show_qr, pdf_footer_text: plainText(s.pdf_footer_text) || null })}
        </Card>
      )}
      {tab === 'backup' && <Backup />}
    </div>
  );
}

function Branding({ s, onSave, saving }: { s: SchoolSettings; onSave: (p: Partial<SchoolSettings>) => void; setS: (s: SchoolSettings) => void; saving: boolean }) {
  const toast = useToast();
  const [colors, setColors] = useState({ primary_color: s.primary_color, accent_color: s.accent_color });
  const up = (key: 'school_logo_path' | 'ministry_logo_path') => async (files: ReadyFile[]) => {
    try { const path = await uploadFile('school-branding', 'logos', files[0].file, files[0].ext); onSave({ [key]: path }); } catch (e) { toast.error(e); }
  };
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title="شعار المدرسة">
        {s.school_logo_path && <SignedImage bucket="school-branding" path={s.school_logo_path} alt="شعار المدرسة" className="mx-auto mb-3 h-24 object-contain" />}
        <FileUploader categories={['image']} maxMb={2} multiple={false} onReady={up('school_logo_path')} onErrors={(e) => e.forEach((x) => toast.error(x))} />
      </Card>
      <Card title="شعار وزارة التعليم">
        {s.ministry_logo_path && <SignedImage bucket="school-branding" path={s.ministry_logo_path} alt="شعار الوزارة" className="mx-auto mb-3 h-24 object-contain" />}
        <FileUploader categories={['image']} maxMb={2} multiple={false} onReady={up('ministry_logo_path')} onErrors={(e) => e.forEach((x) => toast.error(x))} />
      </Card>
      <Card title="ألوان الهوية (للتقارير والإشارات)">
        <div className="flex flex-wrap gap-4">
          <label className="flex items-center gap-2 text-sm">اللون الأساسي<input type="color" value={colors.primary_color} onChange={(e) => setColors({ ...colors, primary_color: e.target.value })} /></label>
          <label className="flex items-center gap-2 text-sm">اللون الذهبي<input type="color" value={colors.accent_color} onChange={(e) => setColors({ ...colors, accent_color: e.target.value })} /></label>
        </div>
        <Button className="mt-4" icon={Save} loading={saving} onClick={() => onSave(colors)}>حفظ الألوان</Button>
      </Card>
    </div>
  );
}

function Terms({ currentId, onCurrent }: { currentId: string | null; onCurrent: (id: string) => void }) {
  const terms = useTerms();
  const toast = useToast();
  const qc = useQueryClient();
  const [t, setT] = useState({ year_label: '', term_label: 'الفصل الدراسي الأول', start_date: '', end_date: '' });
  const add = useMutation({
    mutationFn: async () => {
      if (!t.year_label || !t.start_date || !t.end_date) throw new Error('أكملي بيانات الفصل');
      if (t.end_date < t.start_date) throw new Error('تاريخ النهاية قبل البداية');
      unwrap(await supabase.from('academic_terms').insert({ ...t, year_label: plainText(t.year_label), term_label: plainText(t.term_label) }));
    },
    onSuccess: () => { toast.success('أضيف الفصل'); qc.invalidateQueries({ queryKey: ['terms'] }); }, onError: (e) => toast.error(e),
  });
  const setCurrent = useMutation({
    mutationFn: async (id: string) => { unwrap(await supabase.from('academic_terms').update({ is_current: true }).eq('id', id)); onCurrent(id); },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['terms'] }), onError: (e) => toast.error(e),
  });
  return (
    <Card>
      <ul className="mb-4 divide-y divide-stone-100">{terms.data?.map((x: Term) => (
        <li key={x.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
          <span><b>{x.year_label}</b> — {x.term_label} <span className="text-xs text-stone-500">({formatGregorian(x.start_date)} ← {formatGregorian(x.end_date)})</span></span>
          {x.id === currentId || x.is_current ? <Badge tone="bg-emerald-50 text-emerald-800 ring-emerald-300">الفصل الحالي</Badge> : <Button size="sm" variant="secondary" onClick={() => setCurrent.mutate(x.id)}>تعيين كفصل حالي</Button>}
        </li>
      ))}</ul>
      <div className="grid gap-2 sm:grid-cols-5">
        <Input placeholder="العام مثل 1448هـ" value={t.year_label} onChange={(e) => setT({ ...t, year_label: e.target.value })} aria-label="العام" />
        <Select value={t.term_label} onChange={(e) => setT({ ...t, term_label: e.target.value })} aria-label="الفصل"><option>الفصل الدراسي الأول</option><option>الفصل الدراسي الثاني</option><option>الفصل الدراسي الثالث</option></Select>
        <Input type="date" value={t.start_date} onChange={(e) => setT({ ...t, start_date: e.target.value })} aria-label="البداية" />
        <Input type="date" value={t.end_date} onChange={(e) => setT({ ...t, end_date: e.target.value })} aria-label="النهاية" />
        <Button icon={Plus} loading={add.isPending} onClick={() => add.mutate()}>إضافة</Button>
      </div>
    </Card>
  );
}

function Fields() {
  const fields = useFields(true);
  const toast = useToast();
  const qc = useQueryClient();
  const [n, setN] = useState({ name: '', color: '#0f4c5c' });
  const upsert = useMutation({
    mutationFn: async (f: Partial<FieldT>) => unwrap(f.id ? await supabase.from('activity_fields').update(f).eq('id', f.id) : await supabase.from('activity_fields').insert({ name: plainText(f.name), color: f.color, sort_order: (fields.data?.length ?? 0) + 1 })),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['fields'] }); setN({ name: '', color: '#0f4c5c' }); }, onError: (e) => toast.error(e),
  });
  return (
    <Card>
      <ul className="mb-4 space-y-2">{fields.data?.map((f) => (
        <li key={f.id} className="flex flex-wrap items-center gap-2">
          <input type="color" defaultValue={f.color} onBlur={(e) => e.target.value !== f.color && upsert.mutate({ id: f.id, color: e.target.value })} aria-label={`لون ${f.name}`} />
          <Input className="max-w-sm" defaultValue={f.name} onBlur={(e) => e.target.value !== f.name && upsert.mutate({ id: f.id, name: plainText(e.target.value) })} aria-label="اسم المجال" />
          <Button size="sm" variant="ghost" onClick={() => upsert.mutate({ id: f.id, status: f.status === 'active' ? 'archived' : 'active' })}>{f.status === 'active' ? 'أرشفة' : 'استعادة'}</Button>
        </li>
      ))}</ul>
      <div className="flex gap-2"><input type="color" value={n.color} onChange={(e) => setN({ ...n, color: e.target.value })} aria-label="لون المجال الجديد" />
        <Input placeholder="مجال جديد" value={n.name} onChange={(e) => setN({ ...n, name: e.target.value })} aria-label="مجال جديد" />
        <Button icon={Plus} disabled={n.name.trim().length < 2} onClick={() => upsert.mutate(n)}>إضافة</Button></div>
    </Card>
  );
}

function Backup() {
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  async function run(kind: string, fn: () => Promise<void>) { setBusy(kind); try { await fn(); } catch (e) { toast.error(e); } finally { setBusy(null); } }
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title={<span className="flex items-center gap-2"><DatabaseBackup className="size-4" />نسخة احتياطية كاملة (JSON)</span>}>
        <p className="mb-3 text-sm text-stone-600">تصدير كل بيانات المنصة (عدا الرموز السرية) في ملف واحد. احفظيه في مكان آمن. الملفات المرفوعة تُنسخ من لوحة Supabase (راجعي README).</p>
        <Button icon={DatabaseBackup} loading={busy === 'json'} onClick={() => run('json', async () => {
          const data = await callFunction('backup-export', {});
          downloadBlob(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }), `backup-${todayISO()}.json`);
          toast.success('تم تنزيل النسخة الاحتياطية');
        })}>تنزيل النسخة الاحتياطية</Button>
      </Card>
      <Card title={<span className="flex items-center gap-2"><FileSpreadsheet className="size-4" />تصدير Excel</span>}>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" loading={busy === 'p'} onClick={() => run('p', async () => {
            const rows = unwrap(await supabase.from('v_programs').select('*').limit(10000)) as ProgramRow[];
            await exportExcel(`البرامج-${todayISO()}`, 'البرامج', [{ header: 'الرمز', key: 'code' }, { header: 'البرنامج', key: 'title', width: 36 }, { header: 'المجال', key: 'field_name' }, { header: 'التاريخ', key: 'start_date' }, { header: 'المنفذة', key: 'lead_teacher_name' }, { header: 'حالة التقرير', key: 'report_status' }, { header: 'المستفيدات', key: 'actual_beneficiaries' }, { header: 'الشواهد', key: 'evidence_count' }], rows);
          })}>البرامج</Button>
          <Button variant="secondary" loading={busy === 'r'} onClick={() => run('r', async () => {
            const rows = unwrap(await supabase.from('v_reports').select('*').limit(10000)) as ReportRow[];
            await exportExcel(`التقارير-${todayISO()}`, 'التقارير', [{ header: 'البرنامج', key: 'program_title', width: 36 }, { header: 'الرمز', key: 'program_code' }, { header: 'المنفذة', key: 'author_name' }, { header: 'الحالة', key: 'status' }, { header: 'النسخة', key: 'version' }, { header: 'التنفيذ', key: 'executed_on' }, { header: 'المستفيدات', key: 'actual_beneficiaries' }, { header: 'تحقق الأهداف', key: 'goals_achievement_pct' }, { header: 'الرضا', key: 'satisfaction' }], rows);
          })}>التقارير</Button>
        </div>
      </Card>
    </div>
  );
}
