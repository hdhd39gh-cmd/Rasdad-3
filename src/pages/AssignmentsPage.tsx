// إسناد البرامج للمعلمات: نظرة شاملة للمسند وغير المسند، المواعيد، التقدم، التأخر
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { UserPlus, Search } from 'lucide-react';
import { toArabicError } from '@/lib/errors';
import { Badge, Button, Input, PageHeader, ProgressBar, Select, StatusBadge } from '@/components/ui/ui';
import { DataTable, type ColumnDef, type SortState } from '@/components/ui/DataTable';
import { AssignModal } from '@/components/AssignModal';
import { usePrograms, type ProgramFilters } from '@/hooks/useProgramsQuery';
import { useDebounce } from '@/hooks/useDebounce';
import { useProfiles } from '@/hooks/useLookups';
import { formatGregorian, daysUntil } from '@/lib/dates';
import type { ProgramRow } from '@/lib/types';

export default function AssignmentsPage() {
  const teachers = useProfiles(['teacher', 'coordinator']);
  const [filters, setFilters] = useState<ProgramFilters>({ assigned: '' });
  const [text, setText] = useState('');
  const search = useDebounce(text);
  const [sort, setSort] = useState<SortState>({ key: 'start_date', asc: true });
  const [page, setPage] = useState(0);
  const [target, setTarget] = useState<ProgramRow | null>(null);
  const q = usePrograms({ ...filters, search }, sort, page);
  const set = (p: ProgramFilters) => { setFilters((f) => ({ ...f, ...p })); setPage(0); };

  const columns: ColumnDef<ProgramRow>[] = [
    { key: 'title', header: 'البرنامج', sortable: true, render: (r) => <Link to={`/programs/${r.id}`} className="font-bold text-brand-800 hover:underline">{r.title}</Link> },
    { key: 'start_date', header: 'التنفيذ', sortable: true, hideOnMobile: true, render: (r) => <span className="text-xs">{formatGregorian(r.start_date)}</span> },
    { key: 'lead_teacher_name', header: 'المنفذة', sortable: true, render: (r) => r.lead_teacher_name ?? <Badge tone="bg-amber-50 text-amber-800 ring-amber-300">غير مسند</Badge> },
    { key: 'collaborators_count', header: 'المتعاونات', hideOnMobile: true, render: (r) => r.collaborators_count || '—' },
    { key: 'report_due_date', header: 'موعد التقرير', sortable: true, render: (r) => {
      if (!r.report_due_date) return '—';
      const d = daysUntil(r.report_due_date);
      return <span className={r.is_overdue ? 'font-bold text-rose-700' : d != null && d <= 3 ? 'font-semibold text-amber-700' : ''}>{formatGregorian(r.report_due_date)}{r.is_overdue && ' (متأخر)'}</span>;
    } },
    { key: 'status', header: 'الحالة', render: (r) => <StatusBadge status={r.report_status ?? r.status} /> },
    { key: 'progress', header: 'التقدم', className: 'w-36', hideOnMobile: true, render: (r) => <ProgressBar value={r.progress} /> },
    { key: 'act', header: '', render: (r) => <Button size="sm" variant={r.lead_teacher_id ? 'secondary' : 'primary'} icon={UserPlus} onClick={() => setTarget(r)}>{r.lead_teacher_id ? 'تعديل' : 'إسناد'}</Button> },
  ];

  return (
    <div>
      <PageHeader icon={UserPlus} title="إسناد البرامج للمعلمات" description="تحديد المعلمة المنفذة والمتعاونات والموعد النهائي للتقرير، مع تنبيه تلقائي للمعلمة" />
      <div className="mb-4 grid gap-2 sm:grid-cols-4">
        <div className="relative sm:col-span-2"><Search className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-stone-400" aria-hidden />
          <Input className="pr-9" placeholder="بحث" value={text} onChange={(e) => { setText(e.target.value); setPage(0); }} aria-label="بحث" /></div>
        <Select value={filters.assigned} onChange={(e) => set({ assigned: e.target.value as ProgramFilters['assigned'] })} aria-label="حالة الإسناد"><option value="">الكل</option><option value="no">غير المسندة</option><option value="yes">المسندة</option></Select>
        <Select value={filters.lead ?? ''} onChange={(e) => set({ lead: e.target.value })} aria-label="المعلمة"><option value="">كل المعلمات</option>{teachers.data?.map((t) => <option key={t.id} value={t.id}>{t.full_name}</option>)}</Select>
      </div>
      <DataTable caption="إسناد البرامج" columns={columns} rows={q.data?.rows} loading={q.isFetching} error={q.isError ? toArabicError(q.error) : null}
        sort={sort} onSort={setSort} page={page} pageSize={20} total={q.data?.total} onPage={setPage} />
      {target && <AssignModal open onClose={() => setTarget(null)} programId={target.id} programTitle={target.title} />}
    </div>
  );
}
