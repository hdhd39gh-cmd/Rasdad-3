// لوحة المؤشرات: نسب التنفيذ والتقدم لكل معلمة ومجال، ومؤشرات التقويم، ومتوسطات الأثر
import { useQuery } from '@tanstack/react-query';
import { Gauge, Target, TrendingUp, Users, AlertTriangle, Smile } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { toArabicError, unwrap } from '@/lib/errors';
import { Card, ErrorState, PageHeader, ProgressBar, Spinner, StatCard } from '@/components/ui/ui';
import { HorizontalBars } from '@/components/charts';
import { percent, average } from '@/lib/calc';
import { INDICATOR_LEVEL_LABELS } from '@/lib/constants';
import type { Breakdown, IndicatorsSummary } from '@/lib/statsTypes';
import type { IndicatorLevel } from '@/lib/types';

export default function KpiPage() {
  const b = useQuery({ queryKey: ['breakdown', 'all'], queryFn: async () => unwrap(await supabase.rpc('stats_breakdown')) as Breakdown });
  const ind = useQuery({ queryKey: ['indicators-summary'], queryFn: async () => unwrap(await supabase.rpc('indicators_summary')) as IndicatorsSummary });
  if (b.isError) return <ErrorState message={toArabicError(b.error)} onRetry={() => b.refetch()} />;
  if (!b.data) return <Spinner />;
  const t = b.data.totals;
  const improvements = b.data.impact.map((i) => i.improvement_pct);
  return (
    <div>
      <PageHeader icon={Gauge} title="لوحة المؤشرات" description="مؤشرات الأداء الرئيسية للنشاط الطلابي محسوبة من البيانات الفعلية" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="نسبة تنفيذ البرامج" value={`${percent(t.executed, t.programs)}%`} icon={Gauge} hint={`${t.executed} من ${t.programs}`} />
        <StatCard label="نسبة تحقق المستفيدات" value={`${percent(t.beneficiaries, t.expected_beneficiaries)}%`} icon={Users} tone="gold" hint={`${t.beneficiaries} من ${t.expected_beneficiaries} متوقع`} />
        <StatCard label="متوسط تحقق الأهداف" value={t.avg_achievement != null ? `${t.avg_achievement}%` : '—'} icon={Target} tone="emerald" />
        <StatCard label="متوسط الرضا" value={t.avg_satisfaction != null ? `${t.avg_satisfaction} / 5` : '—'} icon={Smile} tone="wine" />
        <StatCard label="تقارير متأخرة" value={t.overdue} icon={AlertTriangle} tone="rose" />
        <StatCard label="بانتظار المراجعة" value={t.pending} icon={Gauge} tone="amber" />
        <StatCard label="متوسط التحسن (قبلي/بعدي)" value={average(improvements) != null ? `${average(improvements)}%` : '—'} icon={TrendingUp} tone="sky" />
        <StatCard label="متوسط إنجاز مؤشرات التقويم" value={ind.data ? `${ind.data.avg_progress}%` : '—'} icon={Target} tone="brand" />
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card title="تقدم المعلمات (نسبة الإنجاز)">
          {!b.data.by_teacher.length ? <p className="text-sm text-stone-500">لا توجد برامج مسندة</p> : (
            <ul className="space-y-3">{b.data.by_teacher.map((x) => (
              <li key={x.teacher_id}><div className="mb-1 flex justify-between text-sm"><span className="font-semibold">{x.name}</span><span className="text-xs text-stone-500">{x.executed}/{x.total} منفذ{x.overdue ? ` • ${x.overdue} متأخر` : ''}</span></div><ProgressBar value={x.progress} label={x.name} /></li>
            ))}</ul>
          )}
        </Card>
        <Card title="التنفيذ حسب المجال"><HorizontalBars data={b.data.by_field} dataKey="total" name="المخطط" secondKey="executed" secondName="المنفذ" /></Card>
        <Card title="مؤشرات التقويم الخارجي حسب المجال">
          {!ind.data?.by_domain.length ? <p className="text-sm text-stone-500">لا توجد مؤشرات</p> : (
            <ul className="space-y-3">{ind.data.by_domain.map((d) => (
              <li key={d.domain}><div className="mb-1 flex justify-between text-sm"><span className="font-semibold">{d.domain}</span><span className="text-xs text-stone-500">{d.completed}/{d.total} مكتمل</span></div><ProgressBar value={d.avg_progress} label={d.domain} /></li>
            ))}</ul>
          )}
          {ind.data && (
            <div className="mt-4 flex flex-wrap gap-3 text-xs">
              {(Object.keys(INDICATOR_LEVEL_LABELS) as IndicatorLevel[]).map((k) => <span key={k} className="rounded-full bg-stone-100 px-3 py-1">{INDICATOR_LEVEL_LABELS[k]}: <b>{ind.data!.by_level[k] ?? 0}</b></span>)}
            </div>
          )}
        </Card>
        <Card title="المستفيدات حسب المجال"><HorizontalBars data={b.data.by_field} dataKey="beneficiaries" name="المستفيدات" color="#b08d57" /></Card>
      </div>
    </div>
  );
}
