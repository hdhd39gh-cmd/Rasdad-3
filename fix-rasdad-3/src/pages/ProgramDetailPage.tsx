// تفاصيل البرنامج: البيانات، رابط بوابة عين، الإسناد والمتعاونات، التقرير، قياس الأثر، المؤشرات، القوالب، سجل الإسناد
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarHeart, ExternalLink, UserPlus, Copy, Archive, FileText, TrendingUp, History } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { unwrap, toArabicError } from '@/lib/errors';
import type { AuditLog, Program, ProgramRow } from '@/lib/types';
import { useAuth } from '@/auth/AuthProvider';
import { P } from '@/lib/permissions';
import { Badge, Button, Card, ErrorState, KeyValue, PageHeader, ProgressBar, Select, Spinner, StatusBadge } from '@/components/ui/ui';
import { Modal, ConfirmDialog } from '@/components/ui/Modal';
import { ProgramFormModal } from '@/components/ProgramFormModal';
import { AssignModal } from '@/components/AssignModal';
import { DocumentsPanel } from '@/components/DocumentsPanel';
import { useToast } from '@/components/ui/Toast';
import { useFields, useProfiles, useTerms } from '@/hooks/useLookups';
import { GRADE_LABELS, IMPACT_TOOL_LABELS, OCCASION_LABELS, PRIORITY_LABELS, PROGRAM_TYPE_LABELS } from '@/lib/constants';
import { formatBoth, formatDateTime } from '@/lib/dates';
import { safeUrl } from '@/lib/sanitize';

export default function ProgramDetailPage() {
  const { id = '' } = useParams();
  const { can, profile } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();
  const nav = useNavigate();
  const fields = useFields(true);
  const terms = useTerms();
  const people = useProfiles(undefined, true);
  const [edit, setEdit] = useState(false);
  const [assign, setAssign] = useState(false);
  const [dupOpen, setDupOpen] = useState(false);
  const [dupTerm, setDupTerm] = useState('');
  const [archiveOpen, setArchiveOpen] = useState(false);

  const program = useQuery({ queryKey: ['program', id], queryFn: async () => unwrap(await supabase.from('programs').select('*').eq('id', id).single()) as Program });
  const row = useQuery({ queryKey: ['program', id, 'row'], queryFn: async () => unwrap(await supabase.from('v_programs').select('*').eq('id', id).single()) as ProgramRow });
  const collabs = useQuery({ queryKey: ['program', id, 'collabs'], queryFn: async () => unwrap(await supabase.from('program_collaborators').select('teacher_id, role_note').eq('program_id', id).eq('status', 'active')) as { teacher_id: string; role_note: string | null }[] });
  const measures = useQuery({ queryKey: ['program', id, 'impact'], queryFn: async () => unwrap(await supabase.from('impact_measurements').select('id, title, tool').eq('program_id', id)) as { id: string; title: string; tool: keyof typeof IMPACT_TOOL_LABELS }[] });
  const indicators = useQuery({ queryKey: ['program', id, 'indicators'], queryFn: async () => unwrap(await supabase.from('indicator_programs').select('evaluation_indicators(id, number, text)').eq('program_id', id)) as unknown as { evaluation_indicators: { id: string; number: string; text: string } }[] });
  const history = useQuery({
    queryKey: ['program', id, 'history'], enabled: can(P.auditRead),
    queryFn: async () => unwrap(await supabase.from('audit_logs').select('*').in('table_name', ['program_assignments', 'program_collaborators']).or(`record_id.eq.${id},details->>program_id.eq.${id}`).order('created_at', { ascending: false }).limit(30)) as AuditLog[],
  });
  const startReport = useMutation({
    mutationFn: async () => unwrap(await supabase.rpc('start_report', { p_program: id })) as string,
    onSuccess: (rid) => nav(`/reports/${rid}/edit`),
    onError: (e) => toast.error(e),
  });
  const dup = useMutation({
    mutationFn: async () => unwrap(await supabase.rpc('duplicate_program', { p_program: id, p_term: dupTerm || null, p_shift_days: 0 })) as string,
    onSuccess: (nid) => { toast.success('تم نسخ البرنامج'); setDupOpen(false); qc.invalidateQueries({ queryKey: ['programs'] }); nav(`/programs/${nid}`); },
    onError: (e) => toast.error(e),
  });
  const archive = useMutation({
    mutationFn: async () => unwrap(await supabase.from('programs').update({ status: 'archived' }).eq('id', id)),
    onSuccess: () => { toast.success('تمت أرشفة البرنامج دون حذفه'); setArchiveOpen(false); qc.invalidateQueries({ queryKey: ['program', id] }); qc.invalidateQueries({ queryKey: ['programs'] }); },
    onError: (e) => toast.error(e),
  });

  if (program.isError) return <ErrorState message={toArabicError(program.error)} />;
  if (!program.data || !row.data) return <Spinner />;
  const p = program.data;
  const r = row.data;
  const ref = safeUrl(p.reference_url);
  const name = (uid: string) => people.data?.find((x) => x.id === uid)?.full_name ?? '—';
  const isLead = r.lead_teacher_id === profile?.id;

  return (
    <div>
      <PageHeader icon={CalendarHeart} title={p.title} description={`${p.code} • ${PROGRAM_TYPE_LABELS[p.program_type]}`}
        actions={<>
          {ref && <a href={ref} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-xl bg-gold-500 px-4 py-2 text-sm font-semibold text-white hover:bg-gold-600"><ExternalLink className="size-4" />فتح محتوى بوابة عين</a>}
          {can(P.programsAssign) && p.status !== 'archived' && <Button icon={UserPlus} onClick={() => setAssign(true)}>{r.lead_teacher_id ? 'تعديل الإسناد' : 'إسناد'}</Button>}
          {can(P.programsManage) && <Button variant="secondary" onClick={() => setEdit(true)}>تعديل</Button>}
          {can(P.programsManage) && <Button variant="secondary" icon={Copy} onClick={() => setDupOpen(true)}>تكرار لفصل آخر</Button>}
          {can(P.programsManage) && p.status !== 'archived' && <Button variant="ghost" icon={Archive} onClick={() => setArchiveOpen(true)}>أرشفة</Button>}
        </>} />
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <Card title={<span className="flex items-center gap-2">بيانات البرنامج <StatusBadge status={p.status} /></span>}>
            <KeyValue items={[
              { label: 'المجال', value: fields.data?.find((f) => f.id === p.field_id)?.name },
              { label: 'الفصل', value: terms.data?.find((t) => t.id === p.term_id)?.term_label },
              { label: 'الوصف', value: p.description }, { label: 'الهدف العام', value: p.general_goal },
              { label: 'الأهداف التفصيلية', value: p.detailed_goals.map((g, i) => `${i + 1}. ${g}`).join('\n') || '—' },
              { label: 'الفئة المستهدفة', value: p.target_group },
              { label: 'المرحلة والصفوف', value: `${p.stage ?? ''} ${p.grades.map((g) => GRADE_LABELS[g]).join('، ')}` },
              { label: 'العدد المتوقع', value: p.expected_beneficiaries },
              { label: 'تاريخ التنفيذ', value: formatBoth(p.start_date) }, { label: 'الوقت والمكان', value: [p.start_time?.slice(0, 5), p.location].filter(Boolean).join(' — ') || '—' },
              { label: 'المدة', value: p.duration_label }, { label: 'الموارد', value: p.resources },
              { label: 'الميزانية', value: p.budget != null ? `${p.budget} ريال` : '—' }, { label: 'مؤشر النجاح', value: p.success_indicator },
              { label: 'أداة قياس الأثر', value: p.impact_tool ? IMPACT_TOOL_LABELS[p.impact_tool] : '—' },
              { label: 'الأولوية', value: PRIORITY_LABELS[p.priority] },
              { label: 'المناسبة', value: p.occasion ? OCCASION_LABELS[p.occasion] : '—' }, { label: 'الظهور', value: p.is_public ? 'عام لجميع المعلمات' : 'للمسندات فقط' },
            ]} />
          </Card>
          <Card title="القوالب والمرفقات"><DocumentsPanel scope={{ kind: 'program', id }} canEdit={can(P.documentsUpload)} /></Card>
        </div>
        <div className="space-y-4">
          <Card title="الإسناد والتنفيذ">
            <ProgressBar value={r.progress} className="mb-4" />
            <KeyValue cols={1} items={[
              { label: 'المعلمة المنفذة', value: r.lead_teacher_name ?? 'غير مسند' },
              { label: 'المتعاونات', value: collabs.data?.length ? collabs.data.map((c) => name(c.teacher_id)).join('، ') : '—' },
              { label: 'موعد التقرير', value: formatBoth(r.report_due_date) },
              { label: 'حالة التقرير', value: <StatusBadge status={r.report_status} /> },
            ]} />
            <div className="mt-4 flex flex-wrap gap-2">
              {r.report_id && <Link to={`/reports/${r.report_id}`} className="inline-flex items-center gap-1 rounded-xl bg-brand-50 px-3 py-2 text-sm font-semibold text-brand-800 hover:bg-brand-100"><FileText className="size-4" />عرض التقرير</Link>}
              {isLead && (!r.report_status || ['draft', 'returned'].includes(r.report_status)) && (
                <Button size="sm" loading={startReport.isPending} onClick={() => startReport.mutate()}>{r.report_id ? 'استكمال التقرير' : 'بدء التقرير'}</Button>
              )}
            </div>
            {r.is_overdue && <p className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800">التقرير متأخر عن موعده</p>}
          </Card>
          <Card title={<span className="flex items-center gap-2"><TrendingUp className="size-4" />قياس الأثر</span>}>
            {!measures.data?.length ? <p className="text-sm text-stone-500">لا توجد قياسات</p> : (
              <ul className="space-y-1">{measures.data.map((m) => <li key={m.id}><Link to={`/impact/${m.id}`} className="text-sm font-semibold text-brand-800 hover:underline">{m.title}</Link> <Badge>{IMPACT_TOOL_LABELS[m.tool]}</Badge></li>)}</ul>
            )}
            {(can(P.programsManage) || isLead) && <Link to={`/impact?program=${id}`} className="mt-3 inline-block text-xs font-semibold text-brand-700 hover:underline">+ إنشاء قياس أثر</Link>}
          </Card>
          <Card title="مؤشرات التقويم المرتبطة">
            {!indicators.data?.length ? <p className="text-sm text-stone-500">غير مرتبط بمؤشرات</p> : (
              <ul className="space-y-1 text-sm">{indicators.data.map((x) => <li key={x.evaluation_indicators.id}><b dir="ltr">{x.evaluation_indicators.number}</b> — {x.evaluation_indicators.text}</li>)}</ul>
            )}
          </Card>
          {can(P.auditRead) && (
            <Card title={<span className="flex items-center gap-2"><History className="size-4" />سجل الإسناد والتغييرات</span>}>
              {!history.data?.length ? <p className="text-sm text-stone-500">لا يوجد سجل</p> : (
                <ul className="space-y-2 text-xs">{history.data.map((h) => (
                  <li key={h.id} className="rounded-lg bg-sand-50 p-2">
                    <b>{h.table_name === 'program_assignments' ? (h.action === 'insert' ? 'إسناد' : 'تعديل الإسناد') : h.action === 'insert' ? 'إضافة متعاونة' : 'تعديل متعاونة'}</b>
                    {typeof h.details.lead_teacher_id === 'string' && ` — المنفذة: ${name(h.details.lead_teacher_id)}`}
                    {typeof h.details.teacher_id === 'string' && ` — ${name(h.details.teacher_id)}`}
                    {typeof h.details.status === 'string' && h.details.status === 'removed' && ' (أُزيلت)'}
                    <span className="block text-stone-500">{h.actor_id ? name(h.actor_id) : 'النظام'} • {formatDateTime(h.created_at)}</span>
                  </li>
                ))}</ul>
              )}
            </Card>
          )}
        </div>
      </div>
      <ProgramFormModal open={edit} onClose={() => setEdit(false)} program={p} />
      <AssignModal open={assign} onClose={() => setAssign(false)} programId={id} programTitle={p.title} />
      <Modal open={dupOpen} onClose={() => setDupOpen(false)} title="تكرار البرنامج لفصل أو سنة أخرى" size="sm" footer={<>
        <Button variant="secondary" onClick={() => setDupOpen(false)}>إلغاء</Button><Button loading={dup.isPending} onClick={() => dup.mutate()}>تكرار</Button>
      </>}>
        <p className="mb-3 text-sm text-stone-600">تُنسخ بيانات البرنامج كمسودة جديدة دون الإسناد أو التقرير.</p>
        <Select value={dupTerm} onChange={(e) => setDupTerm(e.target.value)} aria-label="الفصل الهدف"><option value="">نفس الفصل</option>{terms.data?.map((t) => <option key={t.id} value={t.id}>{t.year_label} — {t.term_label}</option>)}</Select>
      </Modal>
      <ConfirmDialog open={archiveOpen} onClose={() => setArchiveOpen(false)} onConfirm={() => archive.mutate()} loading={archive.isPending} title="أرشفة البرنامج" message="سيُنقل البرنامج للأرشيف ويبقى محفوظًا مع تقاريره وشواهده دون حذف." confirmLabel="أرشفة" />
    </div>
  );
}
