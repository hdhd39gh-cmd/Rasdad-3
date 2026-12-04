// نموذج تقرير التنفيذ — مصمم للجوال أولًا، مع حفظ تلقائي كمسودة كل بضع ثوانٍ وعند عودة الاتصال
import { useCallback, useEffect, useRef, useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { useForm, type UseFormRegister } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Save, Eye, Send, AlertTriangle, CheckCircle2, CloudOff, Star } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { unwrap, toArabicError } from '@/lib/errors';
import type { Program, Report } from '@/lib/types';
import { reportDraftSchema, reportSubmitSchema, type ReportForm, emptyToNull } from '@/lib/validation';
import { Button, Card, ErrorState, Field, Input, PageHeader, Select, Spinner, Textarea, cx } from '@/components/ui/ui';
import { AttachmentsEditor, useAttachments } from '@/components/AttachmentsEditor';
import { ConfirmDialog } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/Toast';
import { useAuth } from '@/auth/AuthProvider';
import { useOnline } from '@/hooks/useOnline';
import { IMPACT_TOOL_LABELS } from '@/lib/constants';
import { formatHijri, formatDateTime } from '@/lib/dates';
import { improvementPct } from '@/lib/calc';
import { plainText } from '@/lib/sanitize';

const TEXT_FIELDS = ['location', 'executors', 'collaborators_text', 'target_group', 'objectives', 'steps', 'activities', 'resources_used', 'results', 'strengths', 'challenges', 'solutions', 'recommendations'] as const;

function toForm(r: Report): ReportForm {
  return {
    executed_on: r.executed_on ?? '', executed_time: r.executed_time?.slice(0, 5) ?? '', location: r.location ?? '', executors: r.executors ?? '',
    collaborators_text: r.collaborators_text ?? '', target_group: r.target_group ?? '', actual_beneficiaries: r.actual_beneficiaries ?? '',
    objectives: r.objectives ?? '', steps: r.steps ?? '', activities: r.activities ?? '', resources_used: r.resources_used ?? '', results: r.results ?? '',
    strengths: r.strengths ?? '', challenges: r.challenges ?? '', solutions: r.solutions ?? '', recommendations: r.recommendations ?? '',
    goals_achievement_pct: r.goals_achievement_pct ?? '', impact_tool: r.impact_tool ?? '', pre_score: r.pre_score ?? '', post_score: r.post_score ?? '',
    satisfaction: r.satisfaction ?? '', declaration: r.declaration,
  };
}

function toRow(v: ReportForm) {
  const parsed = reportDraftSchema.parse(v);
  const row = emptyToNull(parsed) as Record<string, unknown>;
  for (const k of TEXT_FIELDS) if (typeof row[k] === 'string') row[k] = plainText(row[k] as string) || null;
  return row;
}

function TA({ name, label, register, rows = 3, hint, error, required }: { name: keyof ReportForm; label: string; register: UseFormRegister<ReportForm>; rows?: number; hint?: string; error?: string; required?: boolean }) {
  return <Field label={label} hint={hint} error={error} required={required}>{(p) => <Textarea {...p} rows={rows} {...register(name)} />}</Field>;
}

export default function ReportFormPage() {
  const { id = '' } = useParams();
  const { profile } = useAuth();
  const nav = useNavigate();
  const toast = useToast();
  const qc = useQueryClient();
  const online = useOnline();
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error' | 'offline'>('idle');
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const report = useQuery({ queryKey: ['report', id], queryFn: async () => unwrap(await supabase.from('execution_reports').select('*').eq('id', id).single()) as Report, refetchOnWindowFocus: false });
  const program = useQuery({
    queryKey: ['program', report.data?.program_id], enabled: !!report.data,
    queryFn: async () => unwrap(await supabase.from('programs').select('*').eq('id', report.data!.program_id).single()) as Program,
  });
  const attachments = useAttachments(id);
  const form = useForm<ReportForm>({ resolver: zodResolver(reportDraftSchema), mode: 'onBlur' });
  const { register, formState: { errors, isDirty }, watch, reset, getValues, setError } = form;
  const loaded = useRef(false);
  useEffect(() => { if (report.data && !loaded.current) { reset(toForm(report.data)); loaded.current = true; } }, [report.data, reset]);

  const save = useCallback(async (silent = true) => {
    if (!navigator.onLine) { setSaveState('offline'); return false; }
    setSaveState('saving');
    try {
      const v = getValues();
      unwrap(await supabase.from('execution_reports').update(toRow(v)).eq('id', id));
      reset(v, { keepValues: true });
      setSaveState('saved');
      setSavedAt(new Date().toISOString());
      if (!silent) toast.success('تم حفظ المسودة');
      return true;
    } catch (e) {
      setSaveState('error');
      if (!silent) toast.error(e);
      return false;
    }
  }, [getValues, id, reset, toast]);

  // حفظ تلقائي بعد التوقف عن الكتابة
  const values = watch();
  useEffect(() => {
    if (!loaded.current || !isDirty) return;
    const t = setTimeout(() => { save(true); }, 2500);
    return () => clearTimeout(t);
  }, [values, isDirty, save]);
  // إعادة الحفظ عند عودة الاتصال
  useEffect(() => { if (online && saveState === 'offline' && isDirty) save(true); }, [online, saveState, isDirty, save]);
  // تحذير قبل مغادرة الصفحة مع تغييرات غير محفوظة
  useEffect(() => {
    const h = (e: BeforeUnloadEvent) => { if (isDirty) { e.preventDefault(); } };
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [isDirty]);

  async function submit() {
    const v = getValues();
    const res = reportSubmitSchema.safeParse(v);
    if (!res.success) {
      res.error.issues.forEach((i) => setError(i.path[0] as keyof ReportForm, { message: i.message }));
      toast.error('أكملي الحقول المطلوبة المظللة بالأحمر');
      setConfirm(false);
      document.querySelector('[aria-invalid="true"]')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    setSubmitting(true);
    try {
      if (!(await save(true))) throw new Error('تعذر حفظ التقرير قبل الإرسال');
      unwrap(await supabase.rpc('submit_report', { p_report: id }));
      toast.success('تم إرسال التقرير للمراجعة');
      ['report', 'my-programs', 'my-reports', 'dashboard', 'programs'].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
      nav(`/reports/${id}`, { replace: true });
    } catch (e) { toast.error(e); } finally { setSubmitting(false); setConfirm(false); }
  }

  if (report.isError) return <ErrorState message={toArabicError(report.error)} />;
  if (!report.data || !program.data) return <Spinner />;
  const r = report.data;
  if (r.author_id !== profile?.id || !['draft', 'returned'].includes(r.status)) return <Navigate to={`/reports/${id}`} replace />;
  const imp = improvementPct(Number(values.pre_score) || null, Number(values.post_score) || null);
  const sat = Number(values.satisfaction) || 0;

  return (
    <div className="pb-28">
      <PageHeader title={`تقرير: ${program.data.title}`} description={`${program.data.code} — ${r.status === 'returned' ? 'معاد للتعديل' : 'مسودة'}${r.version ? ` • النسخة ${r.version}` : ''}`} />
      {r.status === 'returned' && r.return_reason && (
        <div role="alert" className="mb-4 flex gap-3 rounded-2xl bg-rose-50 p-4 ring-1 ring-rose-200">
          <AlertTriangle className="size-5 shrink-0 text-rose-700" />
          <div><p className="font-bold text-rose-800">أُعيد التقرير للتعديل</p><p className="mt-1 whitespace-pre-line text-sm text-rose-900">{r.return_reason}</p></div>
        </div>
      )}
      <form className="space-y-4" onSubmit={(e) => e.preventDefault()} noValidate>
        <Card title="بيانات التنفيذ">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Field label="اسم البرنامج">{(p) => <Input {...p} value={program.data!.title} readOnly disabled />}</Field>
            <Field label="رمز البرنامج">{(p) => <Input {...p} value={program.data!.code} readOnly disabled dir="ltr" />}</Field>
            <Field label="تاريخ التنفيذ" error={errors.executed_on?.message} hint={values.executed_on ? formatHijri(values.executed_on) : undefined} required>{(p) => <Input {...p} type="date" {...register('executed_on')} />}</Field>
            <Field label="وقت التنفيذ">{(p) => <Input {...p} type="time" {...register('executed_time')} />}</Field>
            <Field label="مكان التنفيذ">{(p) => <Input {...p} {...register('location')} />}</Field>
            <Field label="الفئة المستهدفة">{(p) => <Input {...p} {...register('target_group')} />}</Field>
            <Field label="اسم المنفذة">{(p) => <Input {...p} {...register('executors')} />}</Field>
            <Field label="المتعاونات" className="sm:col-span-2">{(p) => <Input {...p} {...register('collaborators_text')} />}</Field>
            <Field label="عدد المستفيدات الفعلي" error={errors.actual_beneficiaries?.message} required>{(p) => <Input {...p} type="number" inputMode="numeric" min={0} {...register('actual_beneficiaries')} />}</Field>
          </div>
        </Card>
        <Card title="وصف التنفيذ والنتائج">
          <div className="grid gap-4 md:grid-cols-2">
            <TA name="objectives" label="أهداف التنفيذ" register={register} />
            <TA name="steps" label="وصف خطوات التنفيذ" register={register} rows={4} error={errors.steps?.message} required />
            <TA name="activities" label="الأنشطة المنفذة" register={register} />
            <TA name="resources_used" label="الموارد المستخدمة" register={register} />
            <TA name="results" label="النتائج المحققة" register={register} rows={4} error={errors.results?.message} required />
            <TA name="strengths" label="نقاط القوة" register={register} />
            <TA name="challenges" label="التحديات والصعوبات" register={register} />
            <TA name="solutions" label="الحلول والإجراءات المتخذة" register={register} />
            <TA name="recommendations" label="التوصيات وخطة التحسين" register={register} />
          </div>
        </Card>
        <Card title="قياس الأثر">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="نسبة تحقق الأهداف %" error={errors.goals_achievement_pct?.message}>{(p) => <Input {...p} type="number" min={0} max={100} inputMode="numeric" {...register('goals_achievement_pct')} />}</Field>
            <Field label="أداة قياس الأثر">{(p) => <Select {...p} {...register('impact_tool')}><option value="">—</option>{Object.entries(IMPACT_TOOL_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>}</Field>
            <Field label="نتيجة القياس قبل التنفيذ (من 100)" error={errors.pre_score?.message}>{(p) => <Input {...p} type="number" min={0} max={100} step="0.1" inputMode="decimal" {...register('pre_score')} />}</Field>
            <Field label="نتيجة القياس بعد التنفيذ (من 100)" error={errors.post_score?.message} hint={imp != null ? `نسبة التحسن: ${imp}%` : undefined}>{(p) => <Input {...p} type="number" min={0} max={100} step="0.1" inputMode="decimal" {...register('post_score')} />}</Field>
          </div>
          <fieldset className="mt-4">
            <legend className="mb-2 text-sm font-semibold text-stone-700">مستوى الرضا</legend>
            <div className="flex gap-1" role="radiogroup" aria-label="مستوى الرضا من 1 إلى 5">
              {[1, 2, 3, 4, 5].map((n) => (
                <label key={n} className="cursor-pointer rounded-lg p-1 focus-within:ring-2 focus-within:ring-gold-400">
                  <input type="radio" value={n} className="sr-only" {...register('satisfaction')} aria-label={`${n} من 5`} />
                  <Star className={cx('size-8', n <= sat ? 'fill-gold-500 text-gold-500' : 'text-stone-300')} aria-hidden />
                </label>
              ))}
            </div>
          </fieldset>
        </Card>
        <Card title={`الشواهد والمرفقات (${attachments.data?.length ?? 0})`}>
          <AttachmentsEditor reportId={id} editable />
        </Card>
        <Card>
          <label className={cx('flex items-start gap-3 rounded-xl p-3', errors.declaration ? 'bg-rose-50 ring-1 ring-rose-300' : 'bg-sand-50')}>
            <input type="checkbox" className="mt-1 size-5 accent-brand-700" {...register('declaration')} aria-invalid={errors.declaration ? true : undefined} />
            <span className="text-sm leading-7">أقر بأن جميع البيانات والشواهد الواردة في هذا التقرير صحيحة وتعبر عن التنفيذ الفعلي للبرنامج.</span>
          </label>
          {errors.declaration && <p role="alert" className="mt-1 text-xs font-semibold text-rose-700">{errors.declaration.message}</p>}
        </Card>
      </form>
      {/* شريط إجراءات ثابت أسفل الشاشة للجوال */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-stone-200 bg-white/95 px-4 py-3 backdrop-blur lg:pr-[calc(18rem+1rem)] print:hidden">
        <div className="mx-auto flex max-w-[1400px] flex-wrap items-center gap-2">
          <p className="me-auto flex items-center gap-1 text-xs text-stone-500" role="status" aria-live="polite">
            {saveState === 'saving' && 'جارٍ الحفظ…'}
            {saveState === 'saved' && <><CheckCircle2 className="size-4 text-emerald-600" />حُفظت المسودة {savedAt && formatDateTime(savedAt)}</>}
            {saveState === 'error' && <span className="text-rose-700">تعذر الحفظ التلقائي</span>}
            {saveState === 'offline' && <><CloudOff className="size-4 text-amber-600" />بدون اتصال — سيُحفظ عند عودة الإنترنت</>}
          </p>
          <Button variant="secondary" icon={Save} onClick={() => save(false)} loading={saveState === 'saving'}>حفظ مسودة</Button>
          <Button variant="secondary" icon={Eye} onClick={async () => { await save(true); nav(`/reports/${id}`); }}>معاينة</Button>
          <Button icon={Send} onClick={() => setConfirm(true)} disabled={!online}>إرسال للمراجعة</Button>
        </div>
      </div>
      <ConfirmDialog open={confirm} onClose={() => setConfirm(false)} onConfirm={submit} loading={submitting} title="إرسال التقرير للمراجعة"
        message="بعد الإرسال لن تتمكني من التعديل إلا إذا أعيد إليك التقرير. هل تريدين المتابعة؟" confirmLabel="إرسال" />
    </div>
  );
}
