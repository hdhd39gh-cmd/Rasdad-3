// الصفحة الرئيسية: البطاقات الإحصائية والرسوم والمواعيد والتأخر وآخر العمليات — كلها محسوبة في قاعدة البيانات وتحترم الصلاحيات
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { CalendarClock, CalendarHeart, CheckCircle2, ClipboardCheck, FileClock, FilePen, FileWarning, Images, Layers, Percent, UserCheck, Users, Home, AlertTriangle } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { unwrap, toArabicError } from '@/lib/errors';
import { useAuth } from '@/auth/AuthProvider';
import { Card, ErrorState, PageHeader, ProgressBar, Skeleton, StatCard } from '@/components/ui/ui';
import { MonthlyBars, StatusPie } from '@/components/charts';
import { formatGregorian, formatHijri, formatDateTime } from '@/lib/dates';
import { useSettings } from '@/hooks/useLookups';
import { P } from '@/lib/permissions';
import type { AuditLog } from '@/lib/types';
import { auditActionLabel } from '@/lib/audit';

export interface DashboardStats {
  total_programs: number; upcoming_programs: number; assigned_programs: number; executed_programs: number;
  reports_draft: number; reports_pending: number; reports_returned: number; reports_approved: number;
  completion_pct: number; teachers_count: number; beneficiaries: number; evidence_count: number;
  by_month: { month: string; total: number; executed: number }[]; by_status: { status: string; count: number }[];
  top_fields: { name: string; color: string; executed: number; total: number }[];
  upcoming: { id: string; title: string; code: string; start_date: string; lead: string | null }[];
  overdue: { id: string; title: string; code: string; due: string; lead: string | null; report_id: string | null }[];
}

export default function HomePage() {
  const { profile, can } = useAuth();
  const settings = useSettings();
  const stats = useQuery({ queryKey: ['dashboard'], queryFn: async () => unwrap(await supabase.rpc('dashboard_stats')) as DashboardStats });
  const audit = useQuery({
    queryKey: ['audit-recent'], enabled: can(P.auditRead),
    queryFn: async () => unwrap(await supabase.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(8)) as AuditLog[],
  });
  const s = stats.data;
  const labels = settings.data?.status_labels;

  return (
    <div>
      <PageHeader icon={Home} title={`مرحبًا ${profile?.full_name ?? ''}`} description={`${formatHijri(new Date())} — ${formatGregorian(new Date())}`} />
      {stats.isError ? <ErrorState message={toArabicError(stats.error)} onRetry={() => stats.refetch()} /> : (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
            {!s ? Array.from({ length: 12 }).map((_, i) => <Skeleton key={i} className="h-[76px]" />) : <>
              <StatCard label="إجمالي البرامج" value={s.total_programs} icon={Layers} />
              <StatCard label="البرامج القادمة" value={s.upcoming_programs} icon={CalendarHeart} tone="sky" />
              <StatCard label="البرامج المسندة" value={s.assigned_programs} icon={UserCheck} tone="gold" />
              <StatCard label="البرامج المنفذة" value={s.executed_programs} icon={CheckCircle2} tone="emerald" />
              <StatCard label="التقارير المسودة" value={s.reports_draft} icon={FilePen} />
              <StatCard label="بانتظار المراجعة" value={s.reports_pending} icon={FileClock} tone="amber" />
              <StatCard label="معادة للتعديل" value={s.reports_returned} icon={FileWarning} tone="rose" />
              <StatCard label="التقارير المعتمدة" value={s.reports_approved} icon={ClipboardCheck} tone="emerald" />
              <StatCard label="نسبة الإنجاز العامة" value={`${s.completion_pct}%`} icon={Percent} tone="brand" />
              <StatCard label="المعلمات المشاركات" value={s.teachers_count} icon={Users} tone="wine" />
              <StatCard label="الطالبات المستفيدات" value={s.beneficiaries.toLocaleString('en-US')} icon={Users} tone="gold" />
              <StatCard label="الشواهد المرفوعة" value={s.evidence_count} icon={Images} tone="sky" />
            </>}
          </div>
          {s && (
            <>
              <Card className="mt-4" title="نسبة الإنجاز العامة"><ProgressBar value={s.completion_pct} /></Card>
              <div className="mt-4 grid gap-4 lg:grid-cols-5">
                <Card className="lg:col-span-3" title="البرامج حسب الشهر"><MonthlyBars data={s.by_month} /></Card>
                <Card className="lg:col-span-2" title="توزيع الحالات"><StatusPie data={s.by_status} labels={labels} /></Card>
              </div>
              <div className="mt-4 grid gap-4 lg:grid-cols-3">
                <Card title="أعلى مجالات النشاط تنفيذًا">
                  {!s.top_fields.length ? <p className="text-sm text-stone-500">لا توجد بيانات</p> : (
                    <ul className="space-y-3">
                      {s.top_fields.map((f) => (
                        <li key={f.name}>
                          <div className="mb-1 flex justify-between text-sm"><span className="font-semibold" style={{ color: f.color }}>{f.name}</span><span className="tabular-nums text-stone-500">{f.executed} / {f.total}</span></div>
                          <ProgressBar value={f.total ? (f.executed / f.total) * 100 : 0} label={f.name} />
                        </li>
                      ))}
                    </ul>
                  )}
                </Card>
                <Card title={<span className="flex items-center gap-2"><CalendarClock className="size-4" />المواعيد القريبة</span>}>
                  {!s.upcoming.length ? <p className="text-sm text-stone-500">لا توجد برامج خلال الأسابيع الثلاثة القادمة</p> : (
                    <ul className="divide-y divide-stone-100">
                      {s.upcoming.map((u) => (
                        <li key={u.id} className="py-2">
                          <Link to={can(P.programsManage) || profile?.role !== 'teacher' ? `/programs/${u.id}` : '/my-tasks'} className="font-semibold text-brand-800 hover:underline">{u.title}</Link>
                          <p className="text-xs text-stone-500">{formatGregorian(u.start_date)} — {formatHijri(u.start_date)}{u.lead && ` • ${u.lead}`}</p>
                        </li>
                      ))}
                    </ul>
                  )}
                </Card>
                <Card title={<span className="flex items-center gap-2 text-rose-800"><AlertTriangle className="size-4" />التقارير المتأخرة</span>}>
                  {!s.overdue.length ? <p className="text-sm text-stone-500">لا توجد تقارير متأخرة 👏</p> : (
                    <ul className="divide-y divide-stone-100">
                      {s.overdue.map((o) => (
                        <li key={o.id} className="py-2">
                          <Link to={o.report_id ? `/reports/${o.report_id}` : profile?.role === 'teacher' ? '/my-tasks' : `/programs/${o.id}`} className="font-semibold text-rose-800 hover:underline">{o.title}</Link>
                          <p className="text-xs text-stone-500">الموعد: {formatGregorian(o.due)}{o.lead && ` • ${o.lead}`}</p>
                        </li>
                      ))}
                    </ul>
                  )}
                </Card>
              </div>
              {can(P.auditRead) && (
                <Card className="mt-4" title="آخر العمليات" actions={<Link to="/audit" className="text-sm font-semibold text-brand-700 hover:underline">السجل الكامل</Link>}>
                  {!audit.data?.length ? <p className="text-sm text-stone-500">لا توجد عمليات</p> : (
                    <ul className="divide-y divide-stone-100 text-sm">
                      {audit.data.map((a) => (
                        <li key={a.id} className="flex flex-wrap justify-between gap-2 py-2">
                          <span>{auditActionLabel(a)}</span>
                          <span className="text-xs text-stone-500">{formatDateTime(a.created_at)}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </Card>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}
