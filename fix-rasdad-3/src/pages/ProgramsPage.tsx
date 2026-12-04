// بنك البرامج والمناسبات: بحث وتصفية من الخادم، إنشاء، استيراد وتصدير Excel، نسخ لفصل آخر، أرشفة
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CalendarHeart, Plus, FileSpreadsheet, Upload, ExternalLink, Search } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { toArabicError, unwrap } from '@/lib/errors';
import { useAuth } from '@/auth/AuthProvider';
import { P } from '@/lib/permissions';
import { Badge, Button, Input, PageHeader, ProgressBar, Select, StatusBadge } from '@/components/ui/ui';
import { DataTable, type ColumnDef, type SortState } from '@/components/ui/DataTable';
import { ProgramFormModal } from '@/components/ProgramFormModal';
import { ImportModal } from '@/components/ImportModal';
import { useToast } from '@/components/ui/Toast';
import { usePrograms, buildProgramsQuery, type ProgramFilters } from '@/hooks/useProgramsQuery';
import { useDebounce } from '@/hooks/useDebounce';
import { useFields, useTerms, useSettings } from '@/hooks/useLookups';
import { OCCASION_LABELS, PROGRAM_STATUSES, PROGRAM_TYPE_LABELS, PRIORITY_LABELS, statusLabel, REPORT_STATUSES } from '@/lib/constants';
import { formatGregorian, formatHijri } from '@/lib/dates';
import { exportExcel, PROGRAM_IMPORT_MAP } from '@/lib/excel';
import { mapProgramRows } from '@/lib/importers';
import { safeUrl } from '@/lib/sanitize';
import type { ProgramRow } from '@/lib/types';

export default function ProgramsPage() {
  const { can } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();
  const nav = useNavigate();
  const fields = useFields();
  const terms = useTerms();
  const settings = useSettings();
  const [filters, setFilters] = useState<ProgramFilters>({});
  const [searchText, setSearchText] = useState('');
  const search = useDebounce(searchText);
  const [sort, setSort] = useState<SortState>({ key: 'start_date', asc: true });
  const [page, setPage] = useState(0);
  const [creating, setCreating] = useState(false);
  const [importing, setImporting] = useState(false);
  const [exporting, setExporting] = useState(false);
  const f = { ...filters, search };
  const q = usePrograms(f, sort, page);
  const set = (patch: ProgramFilters) => { setFilters((x) => ({ ...x, ...patch })); setPage(0); };
  const manage = can(P.programsManage);

  const importMut = useMutation({
    mutationFn: async (rows: Record<string, unknown>[]) => {
      for (let i = 0; i < rows.length; i += 100) unwrap(await supabase.from('programs').insert(rows.slice(i, i + 100)));
      return rows.length;
    },
    onSuccess: (n) => { toast.success(`تم استيراد ${n} برنامج`); qc.invalidateQueries({ queryKey: ['programs'] }); },
  });

  async function exportAll() {
    setExporting(true);
    try {
      const rows = unwrap(await buildProgramsQuery(f, '*', false).order('start_date', { ascending: true }).limit(5000)) as unknown as ProgramRow[];
      await exportExcel('بنك-البرامج', 'البرامج', [
        { header: 'الرمز', key: 'code', width: 16 }, { header: 'البرنامج', key: 'title', width: 36 },
        { header: 'النوع', key: 'program_type', value: (r: ProgramRow) => PROGRAM_TYPE_LABELS[r.program_type] },
        { header: 'المجال', key: 'field_name' }, { header: 'التاريخ', key: 'start_date' }, { header: 'الهجري', key: 'h', value: (r: ProgramRow) => (r.start_date ? formatHijri(r.start_date) : '') },
        { header: 'المكان', key: 'location' }, { header: 'المنفذة', key: 'lead_teacher_name', width: 22 }, { header: 'المتعاونات', key: 'collaborators_count' },
        { header: 'المستفيدات المتوقع', key: 'expected_beneficiaries' }, { header: 'المستفيدات الفعلي', key: 'actual_beneficiaries' },
        { header: 'الحالة', key: 's', value: (r: ProgramRow) => statusLabel(r.report_status ?? r.status) }, { header: 'التقدم %', key: 'progress' },
        { header: 'الشواهد', key: 'evidence_count' }, { header: 'الرابط المرجعي', key: 'reference_url', width: 30 },
      ], rows, 'بنك البرامج والمناسبات');
    } catch (e) { toast.error(e); } finally { setExporting(false); }
  }

  const columns: ColumnDef<ProgramRow>[] = [
    { key: 'code', header: 'الرمز', sortable: true, hideOnMobile: true, render: (r) => <span dir="ltr" className="text-xs text-stone-500">{r.code}</span> },
    { key: 'title', header: 'البرنامج', sortable: true, render: (r) => (
      <div><Link to={`/programs/${r.id}`} className="font-bold text-brand-800 hover:underline" onClick={(e) => e.stopPropagation()}>{r.title}</Link>
        <div className="mt-1 flex flex-wrap gap-1">
          <Badge>{PROGRAM_TYPE_LABELS[r.program_type]}</Badge>
          {r.occasion && <Badge tone="bg-gold-50 text-gold-700 ring-gold-200">مناسبة {OCCASION_LABELS[r.occasion]}</Badge>}
          {r.priority === 'high' && <Badge tone="bg-wine-50 text-wine-700 ring-wine-600/30">أولوية {PRIORITY_LABELS.high}</Badge>}
        </div></div>) },
    { key: 'field_name', header: 'المجال', hideOnMobile: true, render: (r) => r.field_name ? <span style={{ color: r.field_color ?? undefined }} className="font-semibold">{r.field_name}</span> : '—' },
    { key: 'start_date', header: 'التاريخ', sortable: true, render: (r) => r.start_date ? <div className="text-xs"><div>{formatGregorian(r.start_date)}</div><div className="text-stone-500">{formatHijri(r.start_date)}</div></div> : '—' },
    { key: 'lead_teacher_name', header: 'المنفذة', hideOnMobile: true, render: (r) => r.lead_teacher_name ?? <span className="text-stone-400">غير مسند</span> },
    { key: 'status', header: 'الحالة', render: (r) => <StatusBadge status={r.report_status ?? r.status} labels={settings.data?.status_labels} /> },
    { key: 'progress', header: 'التقدم', hideOnMobile: true, className: 'w-36', render: (r) => <ProgressBar value={r.progress} /> },
    { key: 'ref', header: '', render: (r) => { const u = safeUrl(r.reference_url); return u ? <a href={u} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} className="inline-flex items-center gap-1 text-xs font-semibold text-brand-700 hover:underline"><ExternalLink className="size-3.5" />عين</a> : null; } },
  ];

  return (
    <div>
      <PageHeader icon={CalendarHeart} title="البرامج والمناسبات" description="بنك البرامج المدرسية القابل للتعديل والاستيراد"
        actions={<>
          <Button variant="secondary" icon={FileSpreadsheet} loading={exporting} onClick={exportAll}>تصدير Excel</Button>
          {manage && <Button variant="secondary" icon={Upload} onClick={() => setImporting(true)}>استيراد Excel</Button>}
          {manage && <Button icon={Plus} onClick={() => setCreating(true)}>برنامج جديد</Button>}
        </>} />
      <div className="mb-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-6">
        <div className="relative lg:col-span-2">
          <Search className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-stone-400" aria-hidden />
          <Input className="pr-9" placeholder="بحث بالاسم أو الرمز أو المنفذة" value={searchText} onChange={(e) => { setSearchText(e.target.value); setPage(0); }} aria-label="بحث" />
        </div>
        <Select value={filters.status ?? ''} onChange={(e) => set({ status: e.target.value })} aria-label="الحالة">
          <option value="">كل الحالات</option>
          <optgroup label="حالة البرنامج">{PROGRAM_STATUSES.map((s) => <option key={s} value={s}>{statusLabel(s)}</option>)}</optgroup>
          <optgroup label="حالة التقرير">{REPORT_STATUSES.filter((s) => s !== 'draft' && s !== 'archived').map((s) => <option key={s} value={s}>{statusLabel(s)}</option>)}</optgroup>
        </Select>
        <Select value={filters.field ?? ''} onChange={(e) => set({ field: e.target.value })} aria-label="المجال"><option value="">كل المجالات</option>{fields.data?.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</Select>
        <Select value={filters.type ?? ''} onChange={(e) => set({ type: e.target.value })} aria-label="النوع"><option value="">كل الأنواع</option>{Object.entries(PROGRAM_TYPE_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>
        <Select value={filters.term ?? ''} onChange={(e) => set({ term: e.target.value })} aria-label="الفصل"><option value="">كل الفصول</option>{terms.data?.map((t) => <option key={t.id} value={t.id}>{t.year_label} — {t.term_label}</option>)}</Select>
      </div>
      <DataTable caption="بنك البرامج" columns={columns} rows={q.data?.rows} loading={q.isFetching} error={q.isError ? toArabicError(q.error) : null} onRetry={() => q.refetch()}
        sort={sort} onSort={setSort} page={page} pageSize={20} total={q.data?.total} onPage={setPage} onRowClick={(r) => nav(`/programs/${r.id}`)} />
      <ProgramFormModal open={creating} onClose={() => setCreating(false)} onSaved={(id) => nav(`/programs/${id}`)} />
      <ImportModal open={importing} onClose={() => setImporting(false)} title="استيراد البرامج من Excel" headerMap={PROGRAM_IMPORT_MAP}
        templateHref="/templates/programs-import-template.xlsx" map={(rows) => mapProgramRows(rows, fields.data ?? [])}
        onImport={async (rows) => { await importMut.mutateAsync(rows); }} preview={(r) => <span><b>{String(r.title)}</b> — {String(r.start_date ?? 'بدون تاريخ')}</span>} />
    </div>
  );
}
