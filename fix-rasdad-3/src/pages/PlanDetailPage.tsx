// تفاصيل الخطة: البيانات الكاملة، البرامج المرتبطة ونسبة تنفيذها، المرفقات، الطباعة وPDF
import { useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Printer, FileDown, ClipboardList } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { unwrap, toArabicError } from '@/lib/errors';
import type { Plan, ProgramRow } from '@/lib/types';
import { Button, Card, ErrorState, KeyValue, PageHeader, ProgressBar, Spinner, StatusBadge } from '@/components/ui/ui';
import { DocumentsPanel } from '@/components/DocumentsPanel';
import { OfficialHeader } from '@/components/OfficialHeader';
import { useAuth } from '@/auth/AuthProvider';
import { P } from '@/lib/permissions';
import { formatBoth } from '@/lib/dates';
import { exportElementToPdf, printPage } from '@/lib/pdf';
import { useFields, useProfiles } from '@/hooks/useLookups';
import { PlanFormModal } from '@/components/PlanFormModal';
import { useToast } from '@/components/ui/Toast';

export default function PlanDetailPage() {
  const { id = '' } = useParams();
  const { can } = useAuth();
  const toast = useToast();
  const ref = useRef<HTMLDivElement>(null);
  const [edit, setEdit] = useState(false);
  const [busy, setBusy] = useState(false);
  const fields = useFields(true);
  const staff = useProfiles(undefined, true);
  const plan = useQuery({ queryKey: ['plan', id], queryFn: async () => unwrap(await supabase.from('activity_plans').select('*').eq('id', id).single()) as Plan });
  const programs = useQuery({ queryKey: ['plan-programs', id], queryFn: async () => unwrap(await supabase.from('v_programs').select('*').eq('plan_id', id).order('start_date')) as ProgramRow[] });
  if (plan.isError) return <ErrorState message={toArabicError(plan.error)} />;
  if (!plan.data) return <Spinner />;
  const p = plan.data;
  const avg = programs.data?.length ? programs.data.reduce((s, x) => s + x.progress, 0) / programs.data.length : 0;
  const names = (ids: string[]) => ids.map((i) => staff.data?.find((s) => s.id === i)?.full_name).filter(Boolean).join('، ') || '—';

  return (
    <div>
      <PageHeader icon={ClipboardList} title={p.title} description={p.plan_type === 'annual' ? 'خطة سنوية' : 'خطة فصلية'}
        actions={<>
          {can(P.plansManage) && <Button variant="secondary" onClick={() => setEdit(true)}>تعديل</Button>}
          <Button variant="secondary" icon={Printer} onClick={printPage}>طباعة</Button>
          <Button icon={FileDown} loading={busy} onClick={async () => { setBusy(true); try { await exportElementToPdf(ref.current!, `خطة-${p.title}`); } catch (e) { toast.error(e); } finally { setBusy(false); } }}>PDF</Button>
        </>} />
      <div ref={ref} className="space-y-4">
        <div className="pdf-only" data-pdf-block><OfficialHeader title={p.title} subtitle={p.plan_type === 'annual' ? 'الخطة السنوية للنشاط الطلابي' : 'الخطة الفصلية للنشاط الطلابي'} /></div>
        <Card data-pdf-block title={<span className="flex items-center gap-2">بيانات الخطة <StatusBadge status={p.status} /></span>}>
          <KeyValue items={[
            { label: 'العام الدراسي', value: p.year_label }, { label: 'المجال', value: fields.data?.find((f) => f.id === p.field_id)?.name ?? 'عام' },
            { label: 'الرؤية', value: p.vision }, { label: 'الرسالة', value: p.mission },
            { label: 'الهدف العام', value: p.general_goal }, { label: 'الفئة المستهدفة', value: p.target_group },
            { label: 'الأهداف التفصيلية', value: p.detailed_goals.map((g, i) => `${i + 1}. ${g}`).join('\n') || '—' },
            { label: 'مؤشرات النجاح', value: p.success_indicators.map((g, i) => `${i + 1}. ${g}`).join('\n') || '—' },
            { label: 'الاحتياج الذي تعالجه', value: p.need_addressed }, { label: 'الموارد', value: p.resources },
            { label: 'الميزانية التقديرية', value: p.budget != null ? `${p.budget} ريال` : '—' }, { label: 'المسؤولات', value: names(p.responsible_ids) },
            { label: 'البداية', value: formatBoth(p.start_date) }, { label: 'النهاية', value: formatBoth(p.end_date) },
            { label: 'الاعتماد', value: p.approved_at ? `اعتمدتها ${names(p.approved_by ? [p.approved_by] : [])} في ${formatBoth(p.approved_at)}` : 'غير معتمدة بعد' },
          ]} />
        </Card>
        <Card data-pdf-block title="البرامج المرتبطة ونسبة التنفيذ">
          <ProgressBar value={avg} className="mb-4" />
          {!programs.data?.length ? <p className="text-sm text-stone-500">لا توجد برامج مرتبطة بهذه الخطة بعد</p> : (
            <table className="w-full text-sm">
              <thead><tr className="bg-sand-100 text-xs text-brand-900"><th className="p-2 text-start">البرنامج</th><th className="p-2 text-start">التاريخ</th><th className="p-2 text-start">المنفذة</th><th className="p-2 text-start">الحالة</th><th className="p-2 text-start">التقدم</th></tr></thead>
              <tbody className="divide-y divide-stone-100">{programs.data.map((r) => (
                <tr key={r.id}><td className="p-2"><Link to={`/programs/${r.id}`} className="font-semibold text-brand-800 hover:underline">{r.title}</Link></td>
                  <td className="p-2 text-xs">{formatBoth(r.start_date)}</td><td className="p-2">{r.lead_teacher_name ?? '—'}</td>
                  <td className="p-2"><StatusBadge status={r.report_status ?? r.status} /></td><td className="w-32 p-2"><ProgressBar value={r.progress} /></td></tr>
              ))}</tbody>
            </table>
          )}
        </Card>
      </div>
      <Card className="mt-4 print:hidden" title="مرفقات الخطة"><DocumentsPanel scope={{ kind: 'plan', id }} canEdit={can(P.documentsUpload)} /></Card>
      <PlanFormModal open={edit} onClose={() => setEdit(false)} plan={p} />
    </div>
  );
}
