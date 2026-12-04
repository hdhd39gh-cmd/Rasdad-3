// التقويم الزمني: عرض شهري وأسبوعي للبرامج والمواعيد النهائية، ميلادي وهجري، وتمييز المناسبات
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { unwrap, toArabicError } from '@/lib/errors';
import type { ProgramRow } from '@/lib/types';
import { Button, ErrorState, PageHeader, Tabs, cx } from '@/components/ui/ui';
import { toISODate, todayISO } from '@/lib/dates';
import { OCCASION_LABELS } from '@/lib/constants';
import { useAuth } from '@/auth/AuthProvider';

const WEEKDAYS = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const hijriDay = new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura-nu-latn', { day: 'numeric' });
const hijriMonth = new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura-nu-latn', { month: 'long', year: 'numeric' });
const gregMonth = new Intl.DateTimeFormat('ar-SA-u-ca-gregory-nu-latn', { month: 'long', year: 'numeric' });

interface Ev { id: string; date: string; title: string; kind: 'program' | 'due'; occasion: string | null; programId: string; reportId: string | null; overdue: boolean; color: string | null }

export default function CalendarPage() {
  const { profile } = useAuth();
  const [view, setView] = useState<'month' | 'week'>('month');
  const [anchor, setAnchor] = useState(() => new Date());
  const range = useMemo(() => {
    if (view === 'month') {
      const first = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
      const start = new Date(first); start.setDate(1 - first.getDay());
      const end = new Date(start); end.setDate(start.getDate() + 41);
      return { start, end };
    }
    const start = new Date(anchor); start.setDate(anchor.getDate() - anchor.getDay());
    const end = new Date(start); end.setDate(start.getDate() + 6);
    return { start, end };
  }, [anchor, view]);
  const from = toISODate(range.start);
  const to = toISODate(range.end);
  const q = useQuery({
    queryKey: ['calendar', from, to],
    queryFn: async () => unwrap(await supabase.from('v_programs').select('*').neq('status', 'archived')
      .or(`and(start_date.gte.${from},start_date.lte.${to}),and(report_due_date.gte.${from},report_due_date.lte.${to})`).limit(1000)) as ProgramRow[],
  });
  const events = useMemo(() => {
    const m = new Map<string, Ev[]>();
    const push = (e: Ev) => m.set(e.date, [...(m.get(e.date) ?? []), e]);
    (q.data ?? []).forEach((p) => {
      if (p.start_date && p.start_date >= from && p.start_date <= to) push({ id: p.id + 's', date: p.start_date, title: p.title, kind: 'program', occasion: p.occasion, programId: p.id, reportId: p.report_id, overdue: false, color: p.field_color });
      if (p.report_due_date && p.report_due_date >= from && p.report_due_date <= to) push({ id: p.id + 'd', date: p.report_due_date, title: `موعد تقرير: ${p.title}`, kind: 'due', occasion: null, programId: p.id, reportId: p.report_id, overdue: p.is_overdue, color: null });
    });
    return m;
  }, [q.data, from, to]);
  const days: Date[] = [];
  for (let d = new Date(range.start); d <= range.end; d.setDate(d.getDate() + 1)) days.push(new Date(d));
  const move = (dir: number) => setAnchor((a) => { const n = new Date(a); if (view === 'month') n.setMonth(a.getMonth() + dir); else n.setDate(a.getDate() + 7 * dir); return n; });
  const today = todayISO();
  const linkFor = (e: Ev) => e.reportId ? `/reports/${e.reportId}` : profile?.role === 'teacher' ? '/my-tasks' : `/programs/${e.programId}`;

  return (
    <div>
      <PageHeader icon={CalendarDays} title="التقويم الزمني" description="البرامج والمناسبات والمواعيد النهائية للتقارير" />
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Button size="sm" variant="secondary" icon={ChevronRight} onClick={() => move(-1)} aria-label="السابق" />
        <Button size="sm" variant="secondary" onClick={() => setAnchor(new Date())}>اليوم</Button>
        <Button size="sm" variant="secondary" icon={ChevronLeft} onClick={() => move(1)} aria-label="التالي" />
        <h2 className="mx-2 text-base font-bold text-brand-900">{gregMonth.format(anchor)} <span className="text-sm font-normal text-gold-700">— {hijriMonth.format(anchor)}</span></h2>
        <div className="ms-auto"><Tabs value={view} onChange={setView} tabs={[{ key: 'month', label: 'شهري' }, { key: 'week', label: 'أسبوعي' }]} /></div>
      </div>
      <div className="mb-3 flex flex-wrap gap-3 text-xs">
        <span className="flex items-center gap-1"><i className="size-3 rounded bg-brand-600" />برنامج</span>
        <span className="flex items-center gap-1"><i className="size-3 rounded bg-gold-500" />مناسبة وطنية/عالمية</span>
        <span className="flex items-center gap-1"><i className="size-3 rounded bg-amber-400" />موعد تقرير</span>
        <span className="flex items-center gap-1"><i className="size-3 rounded bg-rose-600" />متأخر</span>
      </div>
      {q.isError ? <ErrorState message={toArabicError(q.error)} /> : (
        <div className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-stone-200">
          <div className="grid grid-cols-7 bg-sand-100 text-center text-xs font-bold text-brand-900">{WEEKDAYS.map((w) => <div key={w} className="p-2"><span className="hidden sm:inline">{w}</span><span className="sm:hidden">{w.slice(0, 2)}</span></div>)}</div>
          <div className="grid grid-cols-7">
            {days.map((d) => {
              const iso = toISODate(d);
              const evs = events.get(iso) ?? [];
              const out = view === 'month' && d.getMonth() !== anchor.getMonth();
              return (
                <div key={iso} className={cx('border-t border-s border-stone-100 p-1 sm:p-1.5', view === 'month' ? 'min-h-20 sm:min-h-28' : 'min-h-64', out && 'bg-stone-50 text-stone-400')}>
                  <div className="flex items-center justify-between text-[11px]">
                    <span className={cx('grid size-6 place-items-center rounded-full font-bold', iso === today && 'bg-brand-700 text-white')}>{d.getDate()}</span>
                    <span className="text-gold-700">{hijriDay.format(d)}</span>
                  </div>
                  <ul className="mt-1 space-y-0.5">
                    {evs.slice(0, view === 'month' ? 3 : 12).map((e) => (
                      <li key={e.id}>
                        <Link to={linkFor(e)} title={e.title + (e.occasion ? ` (مناسبة ${OCCASION_LABELS[e.occasion as keyof typeof OCCASION_LABELS]})` : '')}
                          className={cx('block truncate rounded px-1 py-0.5 text-[10px] font-semibold sm:text-[11px]',
                            e.kind === 'due' ? (e.overdue ? 'bg-rose-600 text-white' : 'bg-amber-100 text-amber-900') : e.occasion && ['national', 'international'].includes(e.occasion) ? 'bg-gold-500 text-white' : 'bg-brand-50 text-brand-900')}
                          style={e.kind === 'program' && !e.occasion && e.color ? { borderInlineStart: `3px solid ${e.color}` } : undefined}>
                          {e.title}
                        </Link>
                      </li>
                    ))}
                    {evs.length > (view === 'month' ? 3 : 12) && <li className="text-[10px] text-stone-500">+{evs.length - 3} أخرى</li>}
                  </ul>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
