import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { unwrap } from '@/lib/errors';
import type { ReportRow } from '@/lib/types';
import { PAGE_SIZE } from '@/lib/constants';
import type { SortState } from '@/components/ui/DataTable';

export interface ReportFilters { search?: string; status?: string; statuses?: string[]; field?: string; author?: string; from?: string; to?: string }

export function useReports(f: ReportFilters, sort: SortState, page: number, key = 'reports') {
  return useQuery({
    queryKey: [key, f, sort, page],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      let q = supabase.from('v_reports').select('*', { count: 'exact' });
      if (f.search) { const s = f.search.replace(/[%,()]/g, ' ').trim().slice(0, 80); if (s) q = q.or(`program_title.ilike.%${s}%,program_code.ilike.%${s}%,author_name.ilike.%${s}%`); }
      if (f.status) q = q.eq('status', f.status);
      if (f.statuses?.length) q = q.in('status', f.statuses);
      if (f.field) q = q.eq('field_id', f.field);
      if (f.author) q = q.eq('author_id', f.author);
      if (f.from) q = q.gte('executed_on', f.from);
      if (f.to) q = q.lte('executed_on', f.to);
      const res = await q.order(sort.key, { ascending: sort.asc, nullsFirst: false }).order('id').range(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE - 1);
      return { rows: unwrap(res) as ReportRow[], total: res.count ?? 0 };
    },
  });
}
