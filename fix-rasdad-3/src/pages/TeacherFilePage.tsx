// ملف المعلمة: البيانات، البرامج (منفذة/متعاونة)، التقارير، الشواهد، مستندات ملف الإنجاز
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { FolderOpen } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { unwrap, toArabicError } from '@/lib/errors';
import type { Profile, ProgramRow, ReportRow } from '@/lib/types';
import { useAuth } from '@/auth/AuthProvider';
import { P } from '@/lib/permissions';
import { Card, ErrorState, KeyValue, PageHeader, Spinner, StatCard, StatusBadge } from '@/components/ui/ui';
import { DocumentsPanel } from '@/components/DocumentsPanel';
import { ROLE_LABELS } from '@/lib/constants';
import { formatGregorian } from '@/lib/dates';

export default function TeacherFilePage() {
  const { id = '' } = useParams();
  const { profile, can } = useAuth();
  const person = useQuery({ queryKey: ['profile', id], queryFn: async () => unwrap(await supabase.from('profiles').select('*').eq('id', id).single()) as Profile });
  const lead = useQuery({ queryKey: ['teacher-programs', id], queryFn: async () => unwrap(await supabase.from('v_programs').select('*').eq('lead_teacher_id', id).order('start_date')) as ProgramRow[] });
  const collab = useQuery({
    queryKey: ['teacher-collab', id],
    queryFn: async () => {
      const ids = (unwrap(await supabase.from('program_collaborators').select('program_id').eq('teacher_id', id).eq('status', 'active')) as { program_id: string }[]).map((x) => x.program_id);
      if (!ids.length) return [] as ProgramRow[];
      return unwrap(await supabase.from('v_programs').select('*').in('id', ids)) as ProgramRow[];
    },
  });
  const reports = useQuery({ queryKey: ['teacher-reports', id], queryFn: async () => unwrap(await supabase.from('v_reports').select('*').eq('author_id', id).order('updated_at', { ascending: false })) as ReportRow[] });
  if (person.isError) return <ErrorState message={toArabicError(person.error)} />;
  if (!person.data) return <Spinner />;
  const t = person.data;
  const own = profile?.id === id;
  const approved = reports.data?.filter((r) => ['approved', 'archived'].includes(r.status)) ?? [];
  const beneficiaries = approved.reduce((s, r) => s + (r.actual_beneficiaries ?? 0), 0);
  const evidence = reports.data?.reduce((s, r) => s + r.evidence_count, 0) ?? 0;
  const list = (rows: ProgramRow[] | undefined) => !rows?.length ? <p className="text-sm text-stone-500">لا يوجد</p> : (
    <ul className="divide-y divide-stone-100">{rows.map((p) => (
      <li key={p.id} className="flex items-center justify-between gap-2 py-2 text-sm">
        <span><Link to={p.report_id ? `/reports/${p.report_id}` : `/programs/${p.id}`} className="font-semibold text-brand-800 hover:underline">{p.title}</Link><span className="block text-xs text-stone-500">{formatGregorian(p.start_date)}</span></span>
        <StatusBadge status={p.report_status ?? p.status} />
      </li>
    ))}</ul>
  );
  return (
    <div>
      <PageHeader icon={FolderOpen} title={`ملف: ${t.full_name}`} description={t.job_title ?? ROLE_LABELS[t.role]} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="برامج منفذة رئيسية" value={lead.data?.length ?? 0} />
        <StatCard label="برامج متعاونة" value={collab.data?.length ?? 0} tone="gold" />
        <StatCard label="تقارير معتمدة" value={approved.length} tone="emerald" />
        <StatCard label="المستفيدات / الشواهد" value={`${beneficiaries} / ${evidence}`} tone="sky" />
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card title="البيانات"><KeyValue cols={1} items={[
          { label: 'الدور', value: ROLE_LABELS[t.role] }, { label: 'التخصص', value: t.specialty }, { label: 'الجوال', value: t.phone },
          { label: 'البريد', value: t.email }, { label: 'الرقم الوظيفي', value: t.employee_no },
        ]} /></Card>
        <Card title="البرامج المنفذة">{list(lead.data)}</Card>
        <Card title="البرامج المتعاونة فيها">{list(collab.data)}</Card>
      </div>
      <Card className="mt-4" title="ملف الإنجاز والمستندات"><DocumentsPanel scope={{ kind: 'teacher', id }} canEdit={own || can(P.documentsUpload)} /></Card>
    </div>
  );
}
