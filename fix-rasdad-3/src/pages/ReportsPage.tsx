// قائمة تقارير التنفيذ (المعلمة ترى تقاريرها والتي تشارك فيها فقط بحكم RLS)
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { FileText, Search } from 'lucide-react';
import { toArabicError } from '@/lib/errors';
import { Input, PageHeader, Select, StatusBadge } from '@/components/ui/ui';
import { DataTable, type ColumnDef, type SortState } from '@/components/ui/DataTable';
import { useReports, type ReportFilters } from '@/hooks/useReportsQuery';
import { useDebounce } from '@/hooks/useDebounce';
import { useFields, useProfiles, useSettings } from '@/hooks/useLookups';
import { useAuth } from '@/auth/AuthProvider';
import { REPORT_STATUSES, statusLabel } from '@/lib/constants';
import { formatGregorian, formatDateTime } from '@/lib/dates';
import type { ReportRow } from '@/lib/types';

export default function ReportsPage() {
  const { profile } = useAuth();
  const nav = useNavigate();
  const fields = useFields();
  const settings = useSettings();
  const teachers = useProfiles(['teacher', 'coordinator']);
  const [f, setF] = useState<ReportFilters>({});
  const [text, setText] = useState('');
  const search = useDebounce(text);
  const [sort, setSort] = useState<SortState>({ key: 'updated_at', asc: false });
  const [page, setPage] = useState(0);
  const q = useReports({ ...f, search }, sort, page);
  const set = (p: ReportFilters) => { setF((x) => ({ ...x, ...p })); setPage(0); };
  const staff = profile?.role !== 'teacher';

  const cols: ColumnDef<ReportRow>[] = [
    { key: 'program_title', header: 'البرنامج', sortable: true, render: (r) => <div><Link to={`/reports/${r.id}`} className="font-bold text-brand-800 hover:underline" onClick={(e) => e.stopPropagation()}>{r.program_title}</Link><p dir="ltr" className="text-end text-[11px] text-stone-400">{r.program_code}</p></div> },
    { key: 'author_name', header: 'المنفذة', sortable: true, hideOnMobile: true, render: (r) => r.author_name },
    { key: 'executed_on', header: 'التنفيذ', sortable: true, hideOnMobile: true, render: (r) => formatGregorian(r.executed_on) },
    { key: 'actual_beneficiaries', header: 'المستفيدات', sortable: true, hideOnMobile: true, render: (r) => r.actual_beneficiaries ?? '—' },
    { key: 'evidence_count', header: 'الشواهد', hideOnMobile: true, render: (r) => r.evidence_count },
    { key: 'status', header: 'الحالة', sortable: true, render: (r) => <StatusBadge status={r.status} labels={settings.data?.status_labels} /> },
    { key: 'updated_at', header: 'آخر تحديث', sortable: true, hideOnMobile: true, render: (r) => <span className="text-xs">{formatDateTime(r.updated_at)}</span> },
  ];
  return (
    <div>
      <PageHeader icon={FileText} title="تقارير التنفيذ" description="جميع تقارير تنفيذ البرامج وحالاتها" />
      <div className="mb-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-6">
        <div className="relative lg:col-span-2"><Search className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-stone-400" aria-hidden />
          <Input className="pr-9" placeholder="بحث بالبرنامج أو الرمز أو المنفذة" value={text} onChange={(e) => { setText(e.target.value); setPage(0); }} aria-label="بحث" /></div>
        <Select value={f.status ?? ''} onChange={(e) => set({ status: e.target.value })} aria-label="الحالة"><option value="">كل الحالات</option>{REPORT_STATUSES.map((s) => <option key={s} value={s}>{statusLabel(s, settings.data?.status_labels)}</option>)}</Select>
        <Select value={f.field ?? ''} onChange={(e) => set({ field: e.target.value })} aria-label="المجال"><option value="">كل المجالات</option>{fields.data?.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</Select>
        {staff && <Select value={f.author ?? ''} onChange={(e) => set({ author: e.target.value })} aria-label="المعلمة"><option value="">كل المعلمات</option>{teachers.data?.map((t) => <option key={t.id} value={t.id}>{t.full_name}</option>)}</Select>}
      </div>
      <DataTable caption="تقارير التنفيذ" columns={cols} rows={q.data?.rows} loading={q.isFetching} error={q.isError ? toArabicError(q.error) : null}
        sort={sort} onSort={setSort} page={page} pageSize={20} total={q.data?.total} onPage={setPage} onRowClick={(r) => nav(`/reports/${r.id}`)} />
    </div>
  );
}
