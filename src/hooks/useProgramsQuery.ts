// استعلام البرامج من العرض v_programs مع بحث وتصفية وفرز وترقيم من الخادم
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { unwrap } from '@/lib/errors';
import type { ProgramRow } from '@/lib/types';
import { PAGE_SIZE } from '@/lib/constants';
import type { SortState } from '@/components/ui/DataTable';

export interface ProgramFilters {
  search?: string; status?: string; field?: string; type?: string; term?: string; occasion?: string;
  assigned?: '' | 'yes' | 'no'; lead?: string; includeArchived?: boolean;
}

export function buildProgramsQuery(f: ProgramFilters, select = '*', count = true) {
  let q = supabase.from('v_programs').select(select, count ? { count: 'exact' } : undefined);
  if (f.search) {
    const s = f.search.replace(/[%,()]/g, ' ').trim().slice(0, 80);
    if (s) q = q.or(`title.ilike.%${s}%,code.ilike.%${s}%,lead_teacher_name.ilike.%${s}%`);
  }
  if (f.status) q = ['submitted', 'under_review', 'returned', 'recommended', 'approved'].includes(f.status) ? q.eq('report_status', f.status) : q.eq('status', f.status);
  else if (!f.includeArchived) q = q.neq('status', 'archived');
  if (f.field) q = q.eq('field_id', f.field);
  if (f.type) q = q.eq('program_type', f.type);
  if (f.term) q = q.eq('term_id', f.term);
  if (f.occasion) q = q.eq('occasion', f.occasion);
  if (f.lead) q = q.eq('lead_teacher_id', f.lead);
  if (f.assigned === 'yes') q = q.not('lead_teacher_id', 'is', null);
  if (f.assigned === 'no') q = q.is('lead_teacher_id', null);
  return q;
}

export function usePrograms(f: ProgramFilters, sort: SortState, page: number) {
  return useQuery({
    queryKey: ['programs', f, sort, page],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const res = await buildProgramsQuery(f).order(sort.key, { ascending: sort.asc, nullsFirst: false }).order('id').range(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE - 1);
      const rows = unwrap(res) as unknown as ProgramRow[];
      return { rows, total: res.count ?? rows.length };
    },
  });
}
