// تحميل التقرير وكل ما يرتبط به (البرنامج، الشواهد، المراجعات، الاعتمادات، الإصدارات)
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { unwrap } from '@/lib/errors';
import type { Approval, Program, Report, ReportVersion, Review } from '@/lib/types';

export function useReportBundle(id: string) {
  const report = useQuery({ queryKey: ['report', id], queryFn: async () => unwrap(await supabase.from('execution_reports').select('*').eq('id', id).single()) as Report });
  const program = useQuery({
    queryKey: ['program', report.data?.program_id], enabled: !!report.data,
    queryFn: async () => unwrap(await supabase.from('programs').select('*').eq('id', report.data!.program_id).single()) as Program,
  });
  const reviews = useQuery({ queryKey: ['report', id, 'reviews'], queryFn: async () => unwrap(await supabase.from('report_reviews').select('*').eq('report_id', id).order('created_at')) as Review[] });
  const approvals = useQuery({ queryKey: ['report', id, 'approvals'], queryFn: async () => unwrap(await supabase.from('approvals').select('*').eq('report_id', id).order('created_at')) as Approval[] });
  const versions = useQuery({ queryKey: ['report', id, 'versions'], queryFn: async () => unwrap(await supabase.from('report_versions').select('*').eq('report_id', id).order('version').order('created_at')) as ReportVersion[] });
  return { report, program, reviews, approvals, versions };
}
