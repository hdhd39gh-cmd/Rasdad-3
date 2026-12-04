// صفحة المعلمة الخاصة (تعمل ممتازًا على الجوال): برامجها، المسودات، الملاحظات، المواعيد، التنزيل بعد الاعتماد
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ListTodo, ExternalLink, FilePlus2, FilePen, Eye, Download, MessageSquareText, CalendarClock, Bell, CheckSquare, Square } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { unwrap, toArabicError } from '@/lib/errors';
import { useAuth } from '@/auth/AuthProvider';
import type { NotificationRow, ProgramRow, ReportRow, Review } from '@/lib/types';
import { Badge, Button, Card, EmptyState, ErrorState, PageHeader, ProgressBar, Spinner, StatusBadge, cx } from '@/components/ui/ui';
import { useToast } from '@/components/ui/Toast';
import { ROLE_LABELS } from '@/lib/constants';
import { formatGregorian, formatHijri, daysUntil, formatDateTime } from '@/lib/dates';
import { safeUrl, safeInternalPath } from '@/lib/sanitize';

interface Task { id: string; title: string; due_date: string | null; status: string; program_id: string | null }

export default function MyTasksPage() {
  const { profile } = useAuth();
  const uid = profile!.id;
  const nav = useNavigate();
  const toast = useToast();
  const qc = useQueryClient();

  const programs = useQuery({
    queryKey: ['my-programs', uid],
    queryFn: async () => {
      const collab = unwrap(await supabase.from('program_collaborators').select('program_id').eq('teacher_id', uid).eq('status', 'active')) as { program_id: string }[];
      const ids = collab.map((c) => c.program_id);
      let q = supabase.from('v_programs').select('*').neq('status', 'archived').order('start_date', { ascending: true, nullsFirst: false });
      q = ids.length ? q.or(`lead_teacher_id.eq.${uid},id.in.(${ids.join(',')})`) : q.eq('lead_teacher_id', uid);
      return unwrap(await q) as ProgramRow[];
    },
  });
  const reports = useQuery({ queryKey: ['my-reports', uid], queryFn: async () => unwrap(await supabase.from('v_reports').select('*').eq('author_id', uid).order('updated_at', { ascending: false })) as ReportRow[] });
  const notes = useQuery({
    queryKey: ['my-notes', uid], enabled: !!reports.data,
    queryFn: async () => {
      const ids = reports.data!.map((r) => r.id);
      if (!ids.length) return [] as Review[];
      return unwrap(await supabase.from('report_reviews').select('*').in('report_id', ids).not('notes', 'is', null).order('created_at', { ascending: false }).limit(10)) as Review[];
    },
  });
  const tasks = useQuery({ queryKey: ['my-tasks', uid], queryFn: async () => unwrap(await supabase.from('teacher_tasks').select('id, title, due_date, status, program_id').eq('teacher_id', uid).neq('status', 'cancelled').order('due_date', { nullsFirst: false })) as Task[] });
  const notifs = useQuery({ queryKey: ['notifications', uid, 'unread'], queryFn: async () => unwrap(await supabase.from('notifications').select('*').eq('is_read', false).order('created_at', { ascending: false }).limit(5)) as NotificationRow[] });

  const start = useMutation({
    mutationFn: async (programId: string) => unwrap(await supabase.rpc('start_report', { p_program: programId })) as string,
    onSuccess: (rid) => nav(`/reports/${rid}/edit`),
    onError: (e) => toast.error(e),
  });
  const toggleTask = useMutation({
    mutationFn: async (t: Task) => unwrap(await supabase.from('teacher_tasks').update({ status: t.status === 'done' ? 'pending' : 'done' }).eq('id', t.id)),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['my-tasks'] }),
    onError: (e) => toast.error(e),
  });

  if (programs.isError) return <ErrorState message={toArabicError(programs.error)} onRetry={() => programs.refetch()} />;
  const reportTitle = (rid: string) => reports.data?.find((r) => r.id === rid)?.program_title ?? '';

  return (
    <div>
      <PageHeader icon={ListTodo} title="مهامي وبرامجي" description={`${profile!.full_name} — ${profile!.job_title ?? ROLE_LABELS[profile!.role]}`} />
      {!!notifs.data?.length && (
        <Card className="mb-4 bg-gold-50/60" title={<span className="flex items-center gap-2"><Bell className="size-4" />تنبيهات جديدة</span>}>
          <ul className="space-y-2">{notifs.data.map((n) => (
            <li key={n.id} className="text-sm"><button type="button" className="text-start hover:underline" onClick={() => { const p = safeInternalPath(n.link); supabase.from('notifications').update({ is_read: true }).eq('id', n.id).then(() => qc.invalidateQueries({ queryKey: ['notifications'] })); if (p) nav(p); }}>
              <b>{n.title}</b> — {n.body}</button></li>
          ))}</ul>
        </Card>
      )}
      <h2 className="mb-3 text-base font-bold text-brand-900">البرامج المسندة إليّ</h2>
      {programs.isLoading ? <Spinner /> : !programs.data?.length ? <EmptyState icon={ListTodo} title="لا توجد برامج مسندة إليك حاليًا" description="ستظهر هنا البرامج فور إسنادها من رائدة النشاط." /> : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {programs.data.map((p) => {
            const lead = p.lead_teacher_id === uid;
            const d = daysUntil(p.report_due_date);
            const editable = !p.report_status || ['draft', 'returned'].includes(p.report_status);
            const ref = safeUrl(p.reference_url);
            return (
              <article key={p.id} className={cx('flex flex-col rounded-2xl bg-white p-4 shadow-sm ring-1', p.report_status === 'returned' ? 'ring-rose-300' : p.is_overdue ? 'ring-amber-300' : 'ring-stone-200')}>
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-bold text-stone-900">{p.title}</h3>
                  <StatusBadge status={p.report_status ?? p.status} />
                </div>
                <div className="mt-1 flex flex-wrap gap-1"><Badge>{lead ? 'منفذة رئيسية' : 'متعاونة'}</Badge>{p.field_name && <Badge>{p.field_name}</Badge>}</div>
                <p className="mt-2 text-xs text-stone-600"><CalendarClock className="inline size-3.5" /> التنفيذ: {formatGregorian(p.start_date)} — {formatHijri(p.start_date)}</p>
                {p.report_due_date && <p className={cx('text-xs', p.is_overdue ? 'font-bold text-rose-700' : editable && d != null && d >= 0 && d <= 3 ? 'font-semibold text-amber-700' : 'text-stone-600')}>
                  موعد التقرير: {formatGregorian(p.report_due_date)} {p.is_overdue ? '(متأخر)' : editable && d != null && d >= 0 ? `(بعد ${d} يوم)` : ''}</p>}
                <ProgressBar value={p.progress} className="mt-3" />
                <div className="mt-auto flex flex-wrap gap-2 pt-3">
                  {lead && editable && (
                    <Button size="sm" icon={p.report_id ? FilePen : FilePlus2} loading={start.isPending && start.variables === p.id} onClick={() => start.mutate(p.id)}>
                      {!p.report_id ? 'بدء التقرير' : p.report_status === 'returned' ? 'تعديل وإعادة إرسال' : 'استكمال المسودة'}
                    </Button>
                  )}
                  {p.report_id && <Link to={`/reports/${p.report_id}`} className="inline-flex items-center gap-1 rounded-xl bg-brand-50 px-3 py-1.5 text-sm font-semibold text-brand-800"><Eye className="size-4" />عرض</Link>}
                  {p.report_id && (p.report_status === 'approved' || p.report_status === 'archived') && <Link to={`/reports/${p.report_id}/official`} className="inline-flex items-center gap-1 rounded-xl bg-emerald-50 px-3 py-1.5 text-sm font-semibold text-emerald-800"><Download className="size-4" />التقرير المعتمد</Link>}
                  {ref && <a href={ref} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 rounded-xl bg-gold-50 px-3 py-1.5 text-sm font-semibold text-gold-700"><ExternalLink className="size-4" />محتوى عين</a>}
                </div>
              </article>
            );
          })}
        </div>
      )}
      <div className="mt-6 grid gap-4 lg:grid-cols-3">
        <Card title={<span className="flex items-center gap-2"><MessageSquareText className="size-4" />ملاحظات المراجعة</span>}>
          {!notes.data?.length ? <p className="text-sm text-stone-500">لا توجد ملاحظات</p> : (
            <ul className="space-y-3">{notes.data.map((n) => (
              <li key={n.id} className={cx('rounded-xl p-3 text-sm', n.action === 'return' ? 'bg-rose-50' : 'bg-sand-50')}>
                <p className="text-xs font-bold text-stone-500">{reportTitle(n.report_id)} • {n.reviewer_role ? ROLE_LABELS[n.reviewer_role] : ''} • {formatDateTime(n.created_at)}</p>
                <p className="mt-1 whitespace-pre-line">{n.action === 'return' && <b className="text-rose-800">سبب الإعادة: </b>}{n.notes}</p>
              </li>
            ))}</ul>
          )}
        </Card>
        <Card title="مهامي">
          {!tasks.data?.length ? <p className="text-sm text-stone-500">لا توجد مهام</p> : (
            <ul className="space-y-2">{tasks.data.map((t) => (
              <li key={t.id} className="flex items-start gap-2 text-sm">
                <button type="button" aria-label={t.status === 'done' ? 'إلغاء الإنجاز' : 'تعليم كمنجزة'} disabled={!!t.program_id} onClick={() => toggleTask.mutate(t)} className="mt-0.5 text-brand-700 disabled:opacity-50">
                  {t.status === 'done' ? <CheckSquare className="size-4" /> : <Square className="size-4" />}
                </button>
                <span className={t.status === 'done' ? 'text-stone-400 line-through' : ''}>{t.title}{t.due_date && <span className="block text-xs text-stone-500">الموعد: {formatGregorian(t.due_date)}</span>}</span>
              </li>
            ))}</ul>
          )}
        </Card>
        <Card title="تقاريري السابقة">
          {!reports.data?.length ? <p className="text-sm text-stone-500">لا توجد تقارير</p> : (
            <ul className="divide-y divide-stone-100">{reports.data.map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-2 py-2 text-sm">
                <Link to={`/reports/${r.id}`} className="font-semibold text-brand-800 hover:underline">{r.program_title}</Link>
                <StatusBadge status={r.status} />
              </li>
            ))}</ul>
          )}
        </Card>
      </div>
    </div>
  );
}
