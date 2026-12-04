// خطط النشاط السنوية والفصلية: إنشاء، تعديل، نسخ، اعتماد، أرشفة، تصدير
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ClipboardList, Plus, Copy, FileSpreadsheet, CheckCircle2, Archive, Send } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { unwrap, toArabicError } from '@/lib/errors';
import type { Plan } from '@/lib/types';
import { useAuth } from '@/auth/AuthProvider';
import { P } from '@/lib/permissions';
import { Button, Card, EmptyState, ErrorState, PageHeader, ProgressBar, Select, Spinner, StatusBadge } from '@/components/ui/ui';
import { PlanFormModal } from '@/components/PlanFormModal';
import { useToast } from '@/components/ui/Toast';
import { useTerms } from '@/hooks/useLookups';
import { formatGregorian } from '@/lib/dates';
import { exportExcel } from '@/lib/excel';
import { PLAN_STATUSES, statusLabel } from '@/lib/constants';

export default function PlansPage() {
  const { can, profile } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();
  const terms = useTerms();
  const [status, setStatus] = useState('');
  const [term, setTerm] = useState('');
  const [edit, setEdit] = useState<Plan | null | undefined>(undefined);
  const q = useQuery({
    queryKey: ['plans', status, term],
    queryFn: async () => {
      let qb = supabase.from('activity_plans').select('*').order('created_at', { ascending: false });
      if (status) qb = qb.eq('status', status);
      if (term) qb = qb.eq('term_id', term);
      return unwrap(await qb) as Plan[];
    },
  });
  const progress = useQuery({
    queryKey: ['plans-progress'],
    queryFn: async () => {
      const rows = unwrap(await supabase.from('v_programs').select('plan_id, progress').not('plan_id', 'is', null)) as { plan_id: string; progress: number }[];
      const m = new Map<string, { sum: number; n: number }>();
      rows.forEach((r) => { const x = m.get(r.plan_id) ?? { sum: 0, n: 0 }; x.sum += r.progress; x.n++; m.set(r.plan_id, x); });
      return m;
    },
  });
  const act = useMutation({
    mutationFn: async ({ id, patch }: { id: string; patch: Partial<Plan> }) => unwrap(await supabase.from('activity_plans').update(patch).eq('id', id)),
    onSuccess: () => { toast.success('تم تحديث الخطة'); qc.invalidateQueries({ queryKey: ['plans'] }); },
    onError: (e) => toast.error(e),
  });
  const dup = useMutation({
    mutationFn: async (id: string) => unwrap(await supabase.rpc('duplicate_plan', { p_plan: id })),
    onSuccess: () => { toast.success('تم نسخ الخطة كمسودة'); qc.invalidateQueries({ queryKey: ['plans'] }); },
    onError: (e) => toast.error(e),
  });

  const manage = can(P.plansManage);
  return (
    <div>
      <PageHeader icon={ClipboardList} title="خطط النشاط" description="بناء الخطة السنوية والفصلية وربطها بالبرامج ومتابعة نسبة التنفيذ"
        actions={<>
          {q.data?.length ? <Button variant="secondary" icon={FileSpreadsheet} onClick={() => exportExcel('خطط-النشاط', 'الخطط', [
            { header: 'الخطة', key: 'title', width: 36 }, { header: 'النوع', key: 'plan_type', value: (r: Plan) => (r.plan_type === 'annual' ? 'سنوية' : 'فصلية') },
            { header: 'العام', key: 'year_label' }, { header: 'الهدف العام', key: 'general_goal', width: 40 }, { header: 'الأهداف', key: 'detailed_goals', width: 40 },
            { header: 'مؤشرات النجاح', key: 'success_indicators', width: 40 }, { header: 'الميزانية', key: 'budget' },
            { header: 'البداية', key: 'start_date' }, { header: 'النهاية', key: 'end_date' }, { header: 'الحالة', key: 'status', value: (r: Plan) => statusLabel(r.status) },
          ], q.data, 'خطط النشاط')}>Excel</Button> : null}
          {manage && <Button icon={Plus} onClick={() => setEdit(null)}>خطة جديدة</Button>}
        </>} />
      <div className="mb-4 flex flex-wrap gap-2">
        <Select className="w-auto" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="تصفية حسب الحالة"><option value="">كل الحالات</option>{PLAN_STATUSES.map((s) => <option key={s} value={s}>{statusLabel(s)}</option>)}</Select>
        <Select className="w-auto" value={term} onChange={(e) => setTerm(e.target.value)} aria-label="تصفية حسب الفصل"><option value="">كل الفصول</option>{terms.data?.map((t) => <option key={t.id} value={t.id}>{t.year_label} — {t.term_label}</option>)}</Select>
      </div>
      {q.isError ? <ErrorState message={toArabicError(q.error)} onRetry={() => q.refetch()} /> : q.isLoading ? <Spinner /> : !q.data?.length ? (
        <EmptyState icon={ClipboardList} title="لا توجد خطط" description={manage ? 'ابدئي بإنشاء الخطة الفصلية للنشاط.' : 'لم تُعتمد خطط بعد.'} action={manage && <Button icon={Plus} onClick={() => setEdit(null)}>خطة جديدة</Button>} />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {q.data.map((p) => {
            const pr = progress.data?.get(p.id);
            return (
              <Card key={p.id} className="flex flex-col">
                <div className="flex items-start justify-between gap-2">
                  <Link to={`/plans/${p.id}`} className="text-base font-bold text-brand-900 hover:underline">{p.title}</Link>
                  <StatusBadge status={p.status} />
                </div>
                <p className="mt-1 text-xs text-stone-500">{p.plan_type === 'annual' ? 'خطة سنوية' : 'خطة فصلية'} • {p.year_label ?? ''} • {formatGregorian(p.start_date)} ← {formatGregorian(p.end_date)}</p>
                {p.general_goal && <p className="mt-3 line-clamp-3 text-sm text-stone-700">{p.general_goal}</p>}
                <div className="mt-4"><p className="mb-1 text-xs font-semibold text-stone-500">تنفيذ البرامج المرتبطة ({pr?.n ?? 0})</p><ProgressBar value={pr ? pr.sum / pr.n : 0} /></div>
                {manage && (
                  <div className="mt-4 flex flex-wrap gap-1 border-t border-stone-100 pt-3">
                    <Button size="sm" variant="ghost" onClick={() => setEdit(p)}>تعديل</Button>
                    <Button size="sm" variant="ghost" icon={Copy} onClick={() => dup.mutate(p.id)}>نسخ</Button>
                    {p.status === 'draft' && <Button size="sm" variant="ghost" icon={Send} onClick={() => act.mutate({ id: p.id, patch: { status: 'pending_approval' } })}>رفع للاعتماد</Button>}
                    {can(P.plansApprove) && p.status !== 'approved' && p.status !== 'archived' && <Button size="sm" variant="ghost" icon={CheckCircle2} onClick={() => act.mutate({ id: p.id, patch: { status: 'approved', approved_at: new Date().toISOString(), approved_by: profile?.id ?? null } })}>اعتماد</Button>}
                    {p.status !== 'archived' && <Button size="sm" variant="ghost" icon={Archive} onClick={() => act.mutate({ id: p.id, patch: { status: 'archived' } })}>أرشفة</Button>}
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}
      <PlanFormModal open={edit !== undefined} onClose={() => setEdit(undefined)} plan={edit} />
    </div>
  );
}
