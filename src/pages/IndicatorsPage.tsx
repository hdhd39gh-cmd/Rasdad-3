// مؤشرات التقويم الخارجي: جدول بفلاتر، ملخص الاكتمال، إضافة/تعديل/استيراد، الشواهد، تقرير PDF وExcel
import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Target, Plus, Upload, FileSpreadsheet, FileDown, Eye } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { unwrap, toArabicError } from '@/lib/errors';
import type { Indicator, IndicatorLevel } from '@/lib/types';
import { useAuth } from '@/auth/AuthProvider';
import { P } from '@/lib/permissions';
import { Button, Card, ErrorState, Field, Input, LevelBadge, PageHeader, ProgressBar, Select, Spinner, StatCard, Textarea, EmptyState } from '@/components/ui/ui';
import { Modal } from '@/components/ui/Modal';
import { ImportModal } from '@/components/ImportModal';
import { IndicatorDetail } from '@/components/IndicatorDetail';
import { OfficialHeader } from '@/components/OfficialHeader';
import { useToast } from '@/components/ui/Toast';
import { useProfiles } from '@/hooks/useLookups';
import { indicatorSchema, type IndicatorForm, emptyToNull } from '@/lib/validation';
import { INDICATOR_LEVEL_LABELS } from '@/lib/constants';
import { indicatorsCompletion } from '@/lib/calc';
import { formatGregorian } from '@/lib/dates';
import { exportExcel, INDICATOR_IMPORT_MAP } from '@/lib/excel';
import { mapIndicatorRows } from '@/lib/importers';
import { exportElementToPdf } from '@/lib/pdf';

export default function IndicatorsPage() {
  const { can, profile } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();
  const staff = useProfiles();
  const ref = useRef<HTMLDivElement>(null);
  const [f, setF] = useState({ domain: '', level: '', responsible: '' });
  const [edit, setEdit] = useState<Indicator | null | undefined>(undefined);
  const [view, setView] = useState<Indicator | null>(null);
  const [importing, setImporting] = useState(false);
  const [busy, setBusy] = useState(false);
  const manage = can(P.indicatorsManage);

  const q = useQuery({
    queryKey: ['indicators', f],
    queryFn: async () => {
      let qb = supabase.from('v_indicators').select('*').eq('status', 'active').order('number');
      if (f.domain) qb = qb.eq('domain', f.domain);
      if (f.level) qb = qb.eq('level', f.level);
      if (f.responsible) qb = qb.eq('responsible_id', f.responsible);
      return unwrap(await qb) as Indicator[];
    },
  });
  const domains = useQuery({ queryKey: ['indicators', 'domains'], queryFn: async () => [...new Set((unwrap(await supabase.from('evaluation_indicators').select('domain')) as { domain: string }[]).map((d) => d.domain))] });
  const form = useForm<IndicatorForm>({ resolver: zodResolver(indicatorSchema) });
  useEffect(() => {
    if (edit === undefined) return;
    form.reset(edit ? { number: edit.number, standard: edit.standard ?? '', domain: edit.domain, text: edit.text, requirement: edit.requirement ?? '', level: edit.level, progress: edit.progress, responsible_id: edit.responsible_id ?? '', due_date: edit.due_date ?? '', notes: edit.notes ?? '' } : { level: 'not_started', progress: 0 });
  }, [edit, form]);
  const save = useMutation({
    mutationFn: async (v: IndicatorForm) => {
      const row = emptyToNull(indicatorSchema.parse(v));
      // المسؤولة غير المديرة تحدّث المستوى والنسبة والملاحظات فقط
      const patch = manage ? row : { level: row.level, progress: row.progress, notes: row.notes };
      unwrap(edit ? await supabase.from('evaluation_indicators').update(patch).eq('id', edit.id) : await supabase.from('evaluation_indicators').insert(row));
    },
    onSuccess: () => { toast.success('تم حفظ المؤشر'); setEdit(undefined); qc.invalidateQueries({ queryKey: ['indicators'] }); },
    onError: (e) => toast.error(e),
  });
  const rows = q.data ?? [];
  const comp = indicatorsCompletion(rows);
  const e = form.formState.errors;

  return (
    <div>
      <PageHeader icon={Target} title="مؤشرات التقويم الخارجي" description="متابعة مستوى تحقق كل مؤشر وربطه بالبرامج والشواهد"
        actions={<>
          <Button variant="secondary" icon={FileSpreadsheet} disabled={!rows.length} onClick={() => exportExcel('مؤشرات-التقويم', 'المؤشرات', [
            { header: 'الرقم', key: 'number' }, { header: 'المعيار', key: 'standard' }, { header: 'المجال', key: 'domain' }, { header: 'نص المؤشر', key: 'text', width: 50 },
            { header: 'المطلوب', key: 'requirement', width: 40 }, { header: 'مستوى التحقق', key: 'level', value: (r: Indicator) => INDICATOR_LEVEL_LABELS[r.level] },
            { header: 'نسبة الإنجاز', key: 'progress' }, { header: 'المسؤولة', key: 'responsible_name' }, { header: 'الاستحقاق', key: 'due_date' },
            { header: 'الشواهد', key: 'evidence_count' }, { header: 'البرامج', key: 'programs_count' }, { header: 'ملاحظات', key: 'notes', width: 30 },
          ], rows, 'مؤشرات التقويم الخارجي')}>Excel</Button>
          <Button variant="secondary" icon={FileDown} loading={busy} disabled={!rows.length} onClick={async () => { setBusy(true); try { await exportElementToPdf(ref.current!, 'مؤشرات-التقويم-الخارجي'); } catch (err) { toast.error(err); } finally { setBusy(false); } }}>PDF</Button>
          {manage && <Button variant="secondary" icon={Upload} onClick={() => setImporting(true)}>استيراد</Button>}
          {manage && <Button icon={Plus} onClick={() => setEdit(null)}>مؤشر جديد</Button>}
        </>} />
      <div ref={ref} className="space-y-4">
        <div className="pdf-only" data-pdf-block><OfficialHeader title="تقرير مؤشرات التقويم الخارجي" /></div>
        <div data-pdf-block className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard label="إجمالي المؤشرات" value={comp.total} icon={Target} />
          <StatCard label="مكتملة" value={`${comp.completed} (${comp.completedPct}%)`} tone="emerald" />
          <StatCard label="متوسط الإنجاز" value={`${comp.avgProgress}%`} tone="gold" />
          <StatCard label="تحتاج تحسين" value={rows.filter((r) => r.level === 'needs_improvement').length} tone="rose" />
        </div>
        <div className="no-pdf grid gap-2 sm:grid-cols-3">
          <Select value={f.domain} onChange={(ev) => setF({ ...f, domain: ev.target.value })} aria-label="المجال"><option value="">كل المجالات</option>{domains.data?.map((d) => <option key={d}>{d}</option>)}</Select>
          <Select value={f.level} onChange={(ev) => setF({ ...f, level: ev.target.value })} aria-label="الحالة"><option value="">كل المستويات</option>{Object.entries(INDICATOR_LEVEL_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>
          <Select value={f.responsible} onChange={(ev) => setF({ ...f, responsible: ev.target.value })} aria-label="المسؤولة"><option value="">كل المسؤولات</option>{staff.data?.map((s) => <option key={s.id} value={s.id}>{s.full_name}</option>)}</Select>
        </div>
        {q.isError ? <ErrorState message={toArabicError(q.error)} /> : q.isLoading ? <Spinner /> : !rows.length ? <EmptyState icon={Target} title="لا توجد مؤشرات" description={manage ? 'أضيفي المؤشرات أو استورديها من Excel.' : 'لا توجد مؤشرات مسندة إليك.'} /> : (
          <Card data-pdf-block className="overflow-x-auto p-0 sm:p-0">
            <table className="min-w-full text-sm">
              <thead className="bg-sand-100 text-xs text-brand-900"><tr>
                <th className="p-3 text-start">الرقم</th><th className="p-3 text-start">المؤشر</th><th className="hidden p-3 text-start md:table-cell">المجال</th>
                <th className="p-3 text-start">المستوى</th><th className="p-3 text-start">الإنجاز</th><th className="hidden p-3 text-start md:table-cell">المسؤولة</th>
                <th className="hidden p-3 text-start lg:table-cell">الاستحقاق</th><th className="hidden p-3 text-start lg:table-cell">الشواهد</th><th className="no-pdf p-3"></th>
              </tr></thead>
              <tbody className="divide-y divide-stone-100">{rows.map((r) => (
                <tr key={r.id} className="align-top">
                  <td className="p-3 font-bold" dir="ltr">{r.number}</td>
                  <td className="p-3"><p className="font-semibold">{r.text}</p>{r.standard && <p className="text-xs text-stone-500">{r.standard}</p>}</td>
                  <td className="hidden p-3 md:table-cell">{r.domain}</td>
                  <td className="p-3"><LevelBadge level={r.level as IndicatorLevel} /></td>
                  <td className="w-32 p-3"><ProgressBar value={r.progress} /></td>
                  <td className="hidden p-3 md:table-cell">{r.responsible_name ?? '—'}</td>
                  <td className="hidden p-3 text-xs lg:table-cell">{formatGregorian(r.due_date)}</td>
                  <td className="hidden p-3 lg:table-cell">{r.evidence_count}</td>
                  <td className="no-pdf p-3"><div className="flex gap-1">
                    <Button size="sm" variant="ghost" icon={Eye} onClick={() => setView(r)}>الشواهد</Button>
                    {(manage || r.responsible_id === profile?.id) && <Button size="sm" variant="ghost" onClick={() => setEdit(r)}>تحديث</Button>}
                  </div></td>
                </tr>
              ))}</tbody>
            </table>
          </Card>
        )}
      </div>
      <Modal open={edit !== undefined} onClose={() => setEdit(undefined)} title={edit ? `تحديث المؤشر ${edit.number}` : 'مؤشر جديد'} size="lg" footer={<>
        <Button variant="secondary" onClick={() => setEdit(undefined)}>إلغاء</Button>
        <Button loading={save.isPending} onClick={form.handleSubmit((v) => save.mutate(v))}>حفظ</Button>
      </>}>
        <form className="grid gap-4 sm:grid-cols-2" onSubmit={(ev) => ev.preventDefault()} noValidate>
          <fieldset disabled={!manage} className="contents">
            <Field label="رقم المؤشر" error={e.number?.message} required>{(p) => <Input {...p} dir="ltr" {...form.register('number')} />}</Field>
            <Field label="المعيار">{(p) => <Input {...p} {...form.register('standard')} />}</Field>
            <Field label="المجال" error={e.domain?.message} required>{(p) => <Input {...p} list="domains" {...form.register('domain')} />}</Field>
            <datalist id="domains">{domains.data?.map((d) => <option key={d} value={d} />)}</datalist>
            <Field label="المسؤولة">{(p) => <Select {...p} {...form.register('responsible_id')}><option value="">—</option>{staff.data?.map((s) => <option key={s.id} value={s.id}>{s.full_name}</option>)}</Select>}</Field>
            <Field label="نص المؤشر" error={e.text?.message} required className="sm:col-span-2">{(p) => <Textarea {...p} rows={2} {...form.register('text')} />}</Field>
            <Field label="وصف المطلوب" className="sm:col-span-2">{(p) => <Textarea {...p} rows={2} {...form.register('requirement')} />}</Field>
            <Field label="موعد الاستحقاق">{(p) => <Input {...p} type="date" {...form.register('due_date')} />}</Field>
          </fieldset>
          <Field label="مستوى التحقق">{(p) => <Select {...p} {...form.register('level')}>{Object.entries(INDICATOR_LEVEL_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>}</Field>
          <Field label="نسبة الإنجاز %" error={e.progress?.message}>{(p) => <Input {...p} type="number" min={0} max={100} {...form.register('progress')} />}</Field>
          <Field label="ملاحظات" className="sm:col-span-2">{(p) => <Textarea {...p} rows={2} {...form.register('notes')} />}</Field>
        </form>
      </Modal>
      <Modal open={!!view} onClose={() => setView(null)} title={view ? `المؤشر ${view.number}` : ''} size="lg">
        {view && <IndicatorDetail indicator={view} canManage={manage} canAddEvidence={manage || view.responsible_id === profile?.id} />}
      </Modal>
      <ImportModal open={importing} onClose={() => setImporting(false)} title="استيراد المؤشرات من Excel" headerMap={INDICATOR_IMPORT_MAP} templateHref="/templates/indicators-import-template.xlsx"
        map={mapIndicatorRows} preview={(r) => <span><b dir="ltr">{String(r.number)}</b> — {String(r.text)}</span>}
        onImport={async (rows) => { unwrap(await supabase.from('evaluation_indicators').upsert(rows, { onConflict: 'number' })); toast.success(`تم استيراد ${rows.length} مؤشر`); qc.invalidateQueries({ queryKey: ['indicators'] }); }} />
    </div>
  );
}
