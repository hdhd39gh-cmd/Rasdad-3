// سجل العمليات: المستخدمة، العملية، السجل المتأثر، الوقت، تفاصيل آمنة مختصرة
import { useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { History } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { unwrap, toArabicError } from '@/lib/errors';
import type { AuditLog } from '@/lib/types';
import { Input, PageHeader, Select } from '@/components/ui/ui';
import { DataTable, type ColumnDef } from '@/components/ui/DataTable';
import { useProfiles } from '@/hooks/useLookups';
import { auditActionLabel, AUDIT_TABLES } from '@/lib/audit';
import { formatDateTime } from '@/lib/dates';

const PAGE = 30;
export default function AuditPage() {
  const people = useProfiles(undefined, true);
  const [f, setF] = useState({ table: '', actor: '', from: '', to: '' });
  const [page, setPage] = useState(0);
  const q = useQuery({
    queryKey: ['audit', f, page], placeholderData: keepPreviousData,
    queryFn: async () => {
      let qb = supabase.from('audit_logs').select('*', { count: 'exact' });
      if (f.table) qb = qb.eq('table_name', f.table);
      if (f.actor) qb = qb.eq('actor_id', f.actor);
      if (f.from) qb = qb.gte('created_at', f.from);
      if (f.to) qb = qb.lte('created_at', `${f.to}T23:59:59`);
      const res = await qb.order('created_at', { ascending: false }).range(page * PAGE, page * PAGE + PAGE - 1);
      return { rows: unwrap(res) as AuditLog[], total: res.count ?? 0 };
    },
  });
  const set = (p: Partial<typeof f>) => { setF({ ...f, ...p }); setPage(0); };
  const name = (id: string | null) => (id ? people.data?.find((p) => p.id === id)?.full_name ?? 'مستخدمة محذوفة' : 'النظام');
  const cols: ColumnDef<AuditLog>[] = [
    { key: 'created_at', header: 'الوقت', render: (r) => <span className="whitespace-nowrap text-xs">{formatDateTime(r.created_at)}</span> },
    { key: 'actor', header: 'المستخدمة', render: (r) => name(r.actor_id) },
    { key: 'action', header: 'العملية', render: (r) => auditActionLabel(r) },
    { key: 'table', header: 'السجل المتأثر', hideOnMobile: true, render: (r) => <span className="text-xs">{r.table_name ? AUDIT_TABLES[r.table_name] ?? r.table_name : '—'}<br /><span dir="ltr" className="text-stone-400">{r.record_id?.slice(0, 8)}</span></span> },
  ];
  return (
    <div>
      <PageHeader icon={History} title="سجل العمليات" description="سجل تدقيق غير قابل للتعديل لكل العمليات المهمة" />
      <div className="mb-4 grid gap-2 sm:grid-cols-4">
        <Select value={f.table} onChange={(e) => set({ table: e.target.value })} aria-label="السجل"><option value="">كل السجلات</option>{Object.entries(AUDIT_TABLES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>
        <Select value={f.actor} onChange={(e) => set({ actor: e.target.value })} aria-label="المستخدمة"><option value="">كل المستخدمات</option>{people.data?.map((p) => <option key={p.id} value={p.id}>{p.full_name}</option>)}</Select>
        <Input type="date" value={f.from} onChange={(e) => set({ from: e.target.value })} aria-label="من تاريخ" />
        <Input type="date" value={f.to} onChange={(e) => set({ to: e.target.value })} aria-label="إلى تاريخ" />
      </div>
      <DataTable caption="سجل العمليات" columns={cols} rows={q.data?.rows.map((r) => ({ ...r, id: r.id }))} loading={q.isFetching} error={q.isError ? toArabicError(q.error) : null}
        page={page} pageSize={PAGE} total={q.data?.total} onPage={setPage} />
    </div>
  );
}
