// المراجعة والاعتماد: قوائم انتظار حسب المرحلة
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { BadgeCheck } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { toArabicError } from '@/lib/errors';
import { PageHeader, StatusBadge, Tabs } from '@/components/ui/ui';
import { DataTable, type ColumnDef, type SortState } from '@/components/ui/DataTable';
import { useReports } from '@/hooks/useReportsQuery';
import { useAuth } from '@/auth/AuthProvider';
import { P } from '@/lib/permissions';
import { formatDateTime, formatGregorian } from '@/lib/dates';
import type { ReportRow } from '@/lib/types';

type Tab = 'submitted' | 'under_review' | 'recommended' | 'returned' | 'approved';

export default function ReviewsPage() {
  const { can } = useAuth();
  const nav = useNavigate();
  const [tab, setTab] = useState<Tab>(can(P.reportsApprove) && !can(P.reportsReview) ? 'recommended' : 'submitted');
  const [sort, setSort] = useState<SortState>({ key: 'submitted_at', asc: true });
  const [page, setPage] = useState(0);
  const q = useReports({ status: tab }, sort, page, 'reviews-queue');
  const counts = useQuery({
    queryKey: ['reviews-queue', 'counts'],
    queryFn: async () => {
      const out: Record<string, number> = {};
      await Promise.all((['submitted', 'under_review', 'recommended', 'returned', 'approved'] as Tab[]).map(async (s) => {
        const { count } = await supabase.from('execution_reports').select('id', { count: 'exact', head: true }).eq('status', s);
        out[s] = count ?? 0;
      }));
      return out;
    },
  });
  const cols: ColumnDef<ReportRow>[] = [
    { key: 'program_title', header: 'البرنامج', sortable: true, render: (r) => <Link to={`/reports/${r.id}`} className="font-bold text-brand-800 hover:underline">{r.program_title}</Link> },
    { key: 'author_name', header: 'المنفذة', render: (r) => r.author_name },
    { key: 'executed_on', header: 'التنفيذ', hideOnMobile: true, render: (r) => formatGregorian(r.executed_on) },
    { key: 'version', header: 'النسخة', hideOnMobile: true, render: (r) => r.version },
    { key: 'evidence_count', header: 'الشواهد', hideOnMobile: true, render: (r) => r.evidence_count },
    { key: 'submitted_at', header: 'تاريخ الإرسال', sortable: true, render: (r) => <span className="text-xs">{formatDateTime(r.submitted_at)}</span> },
    { key: 'status', header: 'الحالة', render: (r) => <StatusBadge status={r.status} /> },
  ];
  return (
    <div>
      <PageHeader icon={BadgeCheck} title="المراجعة والاعتماد" description="مسودة ← مرسل ← مراجعة رائدة النشاط ← معاد للتعديل أو موصى بالاعتماد ← اعتماد المديرة ← مؤرشف" />
      <Tabs value={tab} onChange={(t) => { setTab(t); setPage(0); }} tabs={[
        { key: 'submitted', label: 'مرسلة', count: counts.data?.submitted }, { key: 'under_review', label: 'تحت المراجعة', count: counts.data?.under_review },
        { key: 'recommended', label: 'موصى باعتمادها', count: counts.data?.recommended }, { key: 'returned', label: 'معادة للتعديل', count: counts.data?.returned },
        { key: 'approved', label: 'معتمدة', count: counts.data?.approved },
      ]} />
      <DataTable caption="قائمة المراجعة" columns={cols} rows={q.data?.rows} loading={q.isFetching} error={q.isError ? toArabicError(q.error) : null}
        sort={sort} onSort={setSort} page={page} pageSize={20} total={q.data?.total} onPage={setPage} onRowClick={(r) => nav(`/reports/${r.id}`)} />
    </div>
  );
}
