// استعلامات مرجعية مشتركة مع تخزين مؤقت (TanStack Query)
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { unwrap } from '@/lib/errors';
import type { Field, Profile, SchoolSettings, Term, AppRole, Plan } from '@/lib/types';

export function useSettings() {
  return useQuery({
    queryKey: ['settings'],
    queryFn: async () => unwrap(await supabase.from('school_settings').select('*').eq('id', 1).single()) as SchoolSettings,
    staleTime: 5 * 60_000,
  });
}

export function useTerms() {
  return useQuery({
    queryKey: ['terms'],
    queryFn: async () => unwrap(await supabase.from('academic_terms').select('*').order('start_date', { ascending: false })) as Term[],
    staleTime: 5 * 60_000,
  });
}

export function useFields(includeArchived = false) {
  return useQuery({
    queryKey: ['fields', includeArchived],
    queryFn: async () => {
      let q = supabase.from('activity_fields').select('*').order('sort_order');
      if (!includeArchived) q = q.eq('status', 'active');
      return unwrap(await q) as Field[];
    },
    staleTime: 5 * 60_000,
  });
}

export function useProfiles(roles?: AppRole[], includeInactive = false) {
  return useQuery({
    queryKey: ['profiles', roles?.join(','), includeInactive],
    queryFn: async () => {
      let q = supabase.from('profiles').select('id, full_name, role, job_title, specialty, phone, email, employee_no, is_active, created_at').order('full_name');
      if (roles?.length) q = q.in('role', roles);
      if (!includeInactive) q = q.eq('is_active', true);
      return unwrap(await q) as Profile[];
    },
    staleTime: 60_000,
  });
}

export function usePlansLookup() {
  return useQuery({
    queryKey: ['plans-lookup'],
    queryFn: async () => unwrap(await supabase.from('activity_plans').select('id, title, status, term_id').neq('status', 'archived').order('created_at', { ascending: false })) as Pick<Plan, 'id' | 'title' | 'status' | 'term_id'>[],
    staleTime: 60_000,
  });
}

export function useCurrentTerm() {
  const s = useSettings();
  const t = useTerms();
  return t.data?.find((x) => x.id === s.data?.current_term_id) ?? t.data?.find((x) => x.is_current) ?? null;
}
