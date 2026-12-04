// التقارير والإحصاءات: تسعة تقارير قابلة للتصفية (الفترة، المعلمة، المجال، البرنامج، الصف، الحالة)
// التصفية والتجميع يتمان في قاعدة البيانات (stats_breakdown + v_programs) مع احترام الصلاحيات.
import { useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { BarChart3, Printer, FileDown, FileSpreadsheet } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { unwrap, toArabicError } from '@/lib/errors';
import type { Breakdown, IndicatorsSummary } from '@/lib/statsTypes';
import type { ProgramRow, Indicator } from '@/lib/types';
import { Button, Card, ErrorState, Field, Input, PageHeader, ProgressBar, Select, Spinner, StatCard, StatusBadge } from '@/components/ui/ui';
import { HorizontalBars, MonthlyBars, StatusPie } from '@/components/charts';
import { OfficialHeader } from '@/components/OfficialHeader';
import { useToast } from '@/components/ui/Toast';
import { useCurrentTerm, useFields, useProfiles } from '@/hooks/useLookups';
import { GRADES, GRADE_LABELS, IMPACT_TOOL_LABELS, INDICATOR_LEVEL_LABELS, REPORT_STATUSES, PROGRAM_STATUSES, statusLabel } from '@/lib/constants';
import { formatGregorian, monthLabel, todayISO } from '@/lib/dates';
import { percent } from '@/lib/calc';
import { exportExcel, type Column } from '@/lib/excel';
import { exportElementToPdf, printPage } from '@/lib/pdf';

const REPORTS = {
  executed: 'البرامج المنفذة والمتأخرة', teachers: 'إنجاز كل معلمة', collaboration: 'المشاركات والتعاون', beneficiaries: 'أعداد المستفيدات',
  impact: 'قياس الأثر', evidence: 'المرفقات والشواهد', indicators: 'المؤشرات الخارجية', timeline: 'التقرير الزمني (شهري/فصلي/سنوي)', full: 'التقرير الشامل لملف النشاط',
} as const;
type Kind = keyof typeof REPORTS;

interface Filters { from: string; to: string; teacher: string; field: string; program: string; grade: string; status: string }

export default function StatisticsPage() {
  const toast = useToast();
  const fields = useFields();
  const teachers = useProfiles(['teacher', 'coordinator']);
  const term = useCurrentTerm();
  const ref = useRef<HTMLDivElement>(null);
  const [kind, setKind] = useState<Kind>('full');
  const [f, setF] = useState<Filters>({ from: '', to: '', teacher: '', field: '', program: '', grade: '', status: '' });
  const [busy, setBusy] = useState(false);
  const params = useMemo(() => ({
    p_from: f.from || null, p_to: f.to || null, p_teacher: f.teacher || null, p_field: f.field || null,
    p_status: f.status || null, p_grade: f.grade || null, p_program: f.program || null,
  }), [f]);
  const b = useQuery({ queryKey: ['breakdown', params], queryFn: async () => unwrap(await supabase.rpc('stats_breakdown', params)) as Breakdown });
  const programs = useQuery({ queryKey: ['programs-lookup-stats'], queryFn: async () => unwrap(await supabase.from('programs').select('id, title').order('title')) as { id: string; title: string }[] });
  const rows = useQuery({
    queryKey: ['stats-rows', params], enabled: ['executed', 'evidence', 'beneficiaries', 'full'].includes(kind),
    queryFn: async () => {
      let q = supabase.from('v_programs').select('*');
      if (f.from) q = q.gte('start_date', f.from);
      if (f.to) q = q.lte('start_date', f.to);
      if (f.teacher) q = q.eq('lead_teacher_id', f.teacher);
      if (f.field) q = q.eq('field_id', f.field);
      if (f.program) q = q.eq('id', f.program);
      if (f.grade) q = q.contains('grades', [f.grade]);
      if (f.status) q = q.or(`status.eq.${f.status},report_status.eq.${f.status}`);
      return unwrap(await q.order('start_date', { nullsFirst: false }).limit(1000)) as ProgramRow[];
    },
  });
  const ind = useQuery({ queryKey: ['indicators-summary'], enabled: ['indicators', 'full'].includes(kind), queryFn: async () => unwrap(await supabase.rpc('indicators_summary')) as IndicatorsSummary });
  const indRows = useQuery({ queryKey: ['indicators', 'all-stats'], enabled: kind === 'indicators', queryFn: async () => unwrap(await supabase.from('v_indicators').select('*').eq('status', 'active').order('number')) as Indicator[] });

  const preset = (p: 'month' | 'term' | 'year' | 'all') => {
    const now = new Date();
    if (p === 'month') setF({ ...f, from: `${todayISO().slice(0, 7)}-01`, to: todayISO() });
    if (p === 'term') setF({ ...f, from: term?.start_date ?? '', to: term?.end_date ?? '' });
    if (p === 'year') setF({ ...f, from: `${now.getFullYear()}-01-01`, to: `${now.getFullYear()}-12-31` });
    if (p === 'all') setF({ ...f, from: '', to: '' });
  };

  async function excel() {
    const d = b.data!;
    const sheets: Record<Kind, () => Promise<void>> = {
      executed: () => exportExcel('البرامج-المنفذة-والمتأخرة', 'البرامج', progCols, rows.data ?? [], REPORTS.executed),
      evidence: () => exportExcel('تقرير-الشواهد', 'الشواهد', [{ header: 'البرنامج', key: 'title', width: 36 }, { header: 'المنفذة', key: 'lead_teacher_name' }, { header: 'عدد الشواهد', key: 'evidence_count' }, { header: 'الحالة', key: 's', value: (r: ProgramRow) => statusLabel(r.report_status ?? r.status) }], rows.data ?? [], REPORTS.evidence),
      beneficiaries: () => exportExcel('تقرير-المستفيدات', 'المستفيدات', [{ header: 'المجال', key: 'name', width: 28 }, { header: 'البرامج', key: 'total' }, { header: 'المنفذ', key: 'executed' }, { header: 'المستفيدات', key: 'beneficiaries' }], d.by_field.map((x, i) => ({ ...x, id: i })), REPORTS.beneficiaries),
      teachers: () => exportExcel('إنجاز-المعلمات', 'المعلمات', [{ header: 'المعلمة', key: 'name', width: 28 }, { header: 'البرامج', key: 'total' }, { header: 'المنفذ', key: 'executed' }, { header: 'المتأخر', key: 'overdue' }, { header: 'المستفيدات', key: 'beneficiaries' }, { header: 'التقدم %', key: 'progress' }], d.by_teacher, REPORTS.teachers),
      collaboration: () => exportExcel('المشاركات-والتعاون', 'التعاون', [{ header: 'المعلمة', key: 'name', width: 28 }, { header: 'برامج متعاونة', key: 'programs' }], d.collaboration, REPORTS.collaboration),
      impact: () => exportExcel('قياس-الأثر', 'الأثر', [{ header: 'البرنامج', key: 'title', width: 32 }, { header: 'الأداة', key: 'tool', value: (r: Breakdown['impact'][number]) => IMPACT_TOOL_LABELS[r.tool as keyof typeof IMPACT_TOOL_LABELS] ?? r.tool }, { header: 'قبلي', key: 'pre_score' }, { header: 'بعدي', key: 'post_score' }, { header: 'التحسن %', key: 'improvement_pct' }, { header: 'الاستجابات', key: 'responses' }, { header: 'متوسط الرضا', key: 'avg_satisfaction' }], d.impact, REPORTS.impact),
      indicators: () => exportExcel('المؤشرات-الخارجية', 'المؤشرات', [{ header: 'الرقم', key: 'number' }, { header: 'المؤشر', key: 'text', width: 50 }, { header: 'المجال', key: 'domain' }, { header: 'المستوى', key: 'level', value: (r: Indicator) => INDICATOR_LEVEL_LABELS[r.level] }, { header: 'الإنجاز %', key: 'progress' }, { header: 'الشواهد', key: 'evidence_count' }], indRows.data ?? [], REPORTS.indicators),
      timeline: () => exportExcel('التقرير-الزمني', 'زمني', [{ header: 'الشهر', key: 'month', value: (r: Breakdown['by_month'][number]) => monthLabel(r.month) }, { header: 'البرامج', key: 'total' }, { header: 'المنفذ', key: 'executed' }, { header: 'المستفيدات', key: 'beneficiaries' }], d.by_month, REPORTS.timeline),
      full: () => exportExcel('التقرير-الشامل', 'شامل', progCols, rows.data ?? [], REPORTS.full),
    };
    try { await sheets[kind](); } catch (e) { toast.error(e); }
  }

  const progCols: Column<ProgramRow>[] = [
    { header: 'الرمز', key: 'code' }, { header: 'البرنامج', key: 'title', width: 34 }, { header: 'المجال', key: 'field_name' }, { header: 'التاريخ', key: 'start_date' },
    { header: 'المنفذة', key: 'lead_teacher_name', width: 22 }, { header: 'المتعاونات', key: 'collaborators_count' }, { header: 'المستفيدات', key: 'actual_beneficiaries' },
    { header: 'الحالة', key: 's', value: (r) => statusLabel(r.report_status ?? r.status) }, { header: 'متأخر', key: 'o', value: (r) => (r.is_overdue ? 'نعم' : '') },
    { header: 'التقدم %', key: 'progress' }, { header: 'الشواهد', key: 'evidence_count' },
  ];

  const d = b.data;
  const t = d?.totals;
  const progTable = (list: ProgramRow[]) => (
    <table className="w-full text-sm">
      <thead className="bg-sand-100 text-xs text-brand-900"><tr><th className="p-2 text-start">البرنامج</th><th className="p-2 text-start">التاريخ</th><th className="p-2 text-start">المنفذة</th><th className="p-2 text-start">المستفيدات</th><th className="p-2 text-start">الشواهد</th><th className="p-2 text-start">الحالة</th></tr></thead>
      <tbody className="divide-y divide-stone-100">{list.map((r) => <tr key={r.id} className={r.is_overdue ? 'bg-rose-50/60' : ''}><td className="p-2 font-semibold">{r.title}</td><td className="p-2 text-xs">{formatGregorian(r.start_date)}</td><td className="p-2">{r.lead_teacher_name ?? '—'}</td><td className="p-2">{r.actual_beneficiaries ?? '—'}</td><td className="p-2">{r.evidence_count}</td><td className="p-2"><StatusBadge status={r.report_status ?? r.status} />{r.is_overdue && <span className="ms-1 text-xs font-bold text-rose-700">متأخر</span>}</td></tr>)}</tbody>
    </table>
  );

  return (
    <div>
      <PageHeader icon={BarChart3} title="التقارير والإحصاءات" description="تقارير قابلة للتصفية مع الطباعة والتصدير إلى PDF وExcel"
        actions={<>
          <Button variant="secondary" icon={Printer} onClick={printPage}>طباعة</Button>
          <Button variant="secondary" icon={FileSpreadsheet} disabled={!d} onClick={excel}>Excel</Button>
          <Button icon={FileDown} loading={busy} disabled={!d} onClick={async () => { setBusy(true); try { await exportElementToPdf(ref.current!, REPORTS[kind]); } catch (e) { toast.error(e); } finally { setBusy(false); } }}>PDF</Button>
        </>} />
      <Card className="mb-4 print:hidden">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="نوع التقرير" className="sm:col-span-2">{(p) => <Select {...p} value={kind} onChange={(e) => setKind(e.target.value as Kind)}>{Object.entries(REPORTS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>}</Field>
          <Field label="من تاريخ">{(p) => <Input {...p} type="date" value={f.from} onChange={(e) => setF({ ...f, from: e.target.value })} />}</Field>
          <Field label="إلى تاريخ">{(p) => <Input {...p} type="date" value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} />}</Field>
          <Field label="المعلمة">{(p) => <Select {...p} value={f.teacher} onChange={(e) => setF({ ...f, teacher: e.target.value })}><option value="">الكل</option>{teachers.data?.map((x) => <option key={x.id} value={x.id}>{x.full_name}</option>)}</Select>}</Field>
          <Field label="المجال">{(p) => <Select {...p} value={f.field} onChange={(e) => setF({ ...f, field: e.target.value })}><option value="">الكل</option>{fields.data?.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</Select>}</Field>
          <Field label="البرنامج">{(p) => <Select {...p} value={f.program} onChange={(e) => setF({ ...f, program: e.target.value })}><option value="">الكل</option>{programs.data?.map((x) => <option key={x.id} value={x.id}>{x.title}</option>)}</Select>}</Field>
          <Field label="الصف">{(p) => <Select {...p} value={f.grade} onChange={(e) => setF({ ...f, grade: e.target.value })}><option value="">الكل</option>{GRADES.map((g) => <option key={g} value={g}>{GRADE_LABELS[g]}</option>)}</Select>}</Field>
          <Field label="الحالة">{(p) => <Select {...p} value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}><option value="">الكل</option>{[...new Set([...PROGRAM_STATUSES, ...REPORT_STATUSES])].map((s) => <option key={s} value={s}>{statusLabel(s)}</option>)}</Select>}</Field>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button size="sm" variant="ghost" onClick={() => preset('month')}>هذا الشهر</Button>
          <Button size="sm" variant="ghost" onClick={() => preset('term')}>الفصل الحالي</Button>
          <Button size="sm" variant="ghost" onClick={() => preset('year')}>هذه السنة</Button>
          <Button size="sm" variant="ghost" onClick={() => preset('all')}>كل الفترات</Button>
        </div>
      </Card>
      {b.isError ? <ErrorState message={toArabicError(b.error)} onRetry={() => b.refetch()} /> : !d || !t ? <Spinner /> : (
        <div ref={ref} className="space-y-4">
          <div className="pdf-only" data-pdf-block><OfficialHeader title={REPORTS[kind]} subtitle={[f.from && `من ${formatGregorian(f.from)}`, f.to && `إلى ${formatGregorian(f.to)}`].filter(Boolean).join(' ') || 'كل الفترات'} /></div>
          <div data-pdf-block className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            <StatCard label="البرامج" value={t.programs} />
            <StatCard label="المنفذة المعتمدة" value={`${t.executed} (${percent(t.executed, t.programs)}%)`} tone="emerald" />
            <StatCard label="المتأخرة" value={t.overdue} tone="rose" />
            <StatCard label="المستفيدات" value={t.beneficiaries} tone="gold" />
            <StatCard label="الشواهد" value={t.evidence} tone="sky" />
          </div>
          {(kind === 'executed' || kind === 'full') && rows.data && (
            <>
              <Card data-pdf-block title="البرامج المنفذة">{progTable(rows.data.filter((r) => ['approved', 'archived'].includes(r.report_status ?? '')))}</Card>
              <Card data-pdf-block title="البرامج المتأخرة">{rows.data.some((r) => r.is_overdue) ? progTable(rows.data.filter((r) => r.is_overdue)) : <p className="text-sm text-stone-500">لا توجد برامج متأخرة</p>}</Card>
            </>
          )}
          {(kind === 'teachers' || kind === 'full') && (
            <Card data-pdf-block title="إنجاز كل معلمة">
              <table className="w-full text-sm"><thead className="bg-sand-100 text-xs"><tr><th className="p-2 text-start">المعلمة</th><th className="p-2">البرامج</th><th className="p-2">المنفذ</th><th className="p-2">المتأخر</th><th className="p-2">المستفيدات</th><th className="w-40 p-2">التقدم</th></tr></thead>
                <tbody className="divide-y divide-stone-100">{d.by_teacher.map((x) => <tr key={x.teacher_id}><td className="p-2 font-semibold">{x.name}</td><td className="p-2 text-center">{x.total}</td><td className="p-2 text-center">{x.executed}</td><td className="p-2 text-center">{x.overdue}</td><td className="p-2 text-center">{x.beneficiaries}</td><td className="p-2"><ProgressBar value={x.progress} /></td></tr>)}</tbody></table>
            </Card>
          )}
          {(kind === 'collaboration' || kind === 'full') && <Card data-pdf-block title="المشاركات والتعاون"><HorizontalBars data={d.collaboration} dataKey="programs" name="برامج متعاونة" color="#8c2f45" /></Card>}
          {(kind === 'beneficiaries' || kind === 'full') && <Card data-pdf-block title="أعداد المستفيدات حسب المجال"><HorizontalBars data={d.by_field} dataKey="beneficiaries" name="المستفيدات" color="#b08d57" /></Card>}
          {(kind === 'impact' || kind === 'full') && (
            <Card data-pdf-block title="قياس الأثر">
              {!d.impact.length ? <p className="text-sm text-stone-500">لا توجد قياسات</p> : (
                <table className="w-full text-sm"><thead className="bg-sand-100 text-xs"><tr><th className="p-2 text-start">البرنامج</th><th className="p-2">الأداة</th><th className="p-2">قبلي</th><th className="p-2">بعدي</th><th className="p-2">التحسن</th><th className="p-2">الاستجابات</th><th className="p-2">الرضا</th></tr></thead>
                  <tbody className="divide-y divide-stone-100">{d.impact.map((x, i) => <tr key={i}><td className="p-2 font-semibold">{x.title}</td><td className="p-2 text-center">{IMPACT_TOOL_LABELS[x.tool as keyof typeof IMPACT_TOOL_LABELS] ?? x.tool}</td><td className="p-2 text-center">{x.pre_score ?? '—'}</td><td className="p-2 text-center">{x.post_score ?? '—'}</td><td className="p-2 text-center">{x.improvement_pct != null ? `${x.improvement_pct}%` : '—'}</td><td className="p-2 text-center">{x.responses}</td><td className="p-2 text-center">{x.avg_satisfaction ?? '—'}</td></tr>)}</tbody></table>
              )}
            </Card>
          )}
          {(kind === 'evidence' || kind === 'full') && rows.data && (
            <Card data-pdf-block title="المرفقات والشواهد حسب البرنامج">
              <HorizontalBars data={rows.data.filter((r) => r.evidence_count > 0).map((r) => ({ name: r.title.slice(0, 30), evidence: r.evidence_count }))} dataKey="evidence" name="الشواهد" />
            </Card>
          )}
          {(kind === 'indicators' || kind === 'full') && ind.data && (
            <Card data-pdf-block title="المؤشرات الخارجية">
              <ul className="space-y-3">{ind.data.by_domain.map((x) => <li key={x.domain}><div className="mb-1 flex justify-between text-sm"><span className="font-semibold">{x.domain}</span><span className="text-xs">{x.completed}/{x.total} مكتمل</span></div><ProgressBar value={x.avg_progress} /></li>)}</ul>
              {kind === 'indicators' && indRows.data && (
                <table className="mt-4 w-full text-sm"><thead className="bg-sand-100 text-xs"><tr><th className="p-2 text-start">الرقم</th><th className="p-2 text-start">المؤشر</th><th className="p-2">المستوى</th><th className="p-2">الإنجاز</th><th className="p-2">الشواهد</th></tr></thead>
                  <tbody className="divide-y divide-stone-100">{indRows.data.map((x) => <tr key={x.id}><td className="p-2" dir="ltr">{x.number}</td><td className="p-2">{x.text}</td><td className="p-2 text-center">{INDICATOR_LEVEL_LABELS[x.level]}</td><td className="p-2 text-center">{x.progress}%</td><td className="p-2 text-center">{x.evidence_count}</td></tr>)}</tbody></table>
              )}
            </Card>
          )}
          {(kind === 'timeline' || kind === 'full') && (
            <div className="grid gap-4 lg:grid-cols-2">
              <Card data-pdf-block title="البرامج حسب الشهر"><MonthlyBars data={d.by_month} /></Card>
              <Card data-pdf-block title="توزيع الحالات"><StatusPie data={d.by_status} /></Card>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
