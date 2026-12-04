// عرض التقرير ومراجعته واعتماده: الإجراءات حسب الحالة والصلاحية، السجل الزمني، الإصدارات والمقارنة
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { FileText, Pencil, Send, PlayCircle, Undo2, ThumbsUp, BadgeCheck, MessageSquarePlus, Archive, Printer, FileSpreadsheet, GitCompare, ShieldCheck } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { unwrap, toArabicError } from '@/lib/errors';
import { callFunction } from '@/lib/api';
import { useAuth } from '@/auth/AuthProvider';
import { availableActions } from '@/lib/workflow';
import { useReportBundle } from '@/hooks/useReportBundle';
import { useAttachments, AttachmentsEditor } from '@/components/AttachmentsEditor';
import { ReportContent } from '@/components/ReportContent';
import { Button, Card, ErrorState, PageHeader, Select, Spinner, StatusBadge } from '@/components/ui/ui';
import { ConfirmDialog, Modal } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/Toast';
import { useFields, useProfiles, useSettings } from '@/hooks/useLookups';
import { ROLE_LABELS } from '@/lib/constants';
import { formatDateTime } from '@/lib/dates';
import { diffSnapshots } from '@/lib/diff';
import { exportExcel } from '@/lib/excel';

const REVIEW_LABELS: Record<string, string> = {
  start_review: 'بدء المراجعة', return: 'إعادة للتعديل', recommend: 'توصية بالاعتماد', note: 'ملاحظة', supervisor_endorse: 'اعتماد إشرافي', approve: 'اعتماد نهائي', archive: 'أرشفة',
};
type Dialog = null | 'submit' | 'return' | 'recommend' | 'approve' | 'note' | 'endorse' | 'archive' | 'start';

export default function ReportViewPage() {
  const { id = '' } = useParams();
  const { profile, permissions } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();
  const nav = useNavigate();
  const { report, program, reviews, approvals, versions } = useReportBundle(id);
  const attachments = useAttachments(id);
  const fields = useFields(true);
  const people = useProfiles(undefined, true);
  const settings = useSettings();
  const [dialog, setDialog] = useState<Dialog>(null);
  const [cmp, setCmp] = useState<{ a: string; b: string } | null>(null);

  const refresh = () => ['report', 'dashboard', 'programs', 'reports', 'reviews-queue', 'my-programs'].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
  const act = useMutation({
    mutationFn: async ({ kind, text }: { kind: Exclude<Dialog, null>; text: string }) => {
      switch (kind) {
        case 'submit': return unwrap(await supabase.rpc('submit_report', { p_report: id }));
        case 'start': return unwrap(await supabase.rpc('start_review', { p_report: id }));
        case 'return': return unwrap(await supabase.rpc('return_report', { p_report: id, p_reason: text }));
        case 'recommend': return unwrap(await supabase.rpc('recommend_report', { p_report: id, p_notes: text || null }));
        case 'note': return unwrap(await supabase.rpc('add_review_note', { p_report: id, p_notes: text, p_endorse: false }));
        case 'endorse': return unwrap(await supabase.rpc('add_review_note', { p_report: id, p_notes: text, p_endorse: true }));
        case 'archive': return unwrap(await supabase.rpc('archive_report', { p_report: id }));
        case 'approve': return callFunction('approve-report', { report_id: id, notes: text || undefined });
      }
    },
    onSuccess: (_d, v) => {
      const msg: Record<string, string> = { submit: 'تم الإرسال للمراجعة', start: 'بدأت المراجعة', return: 'أعيد التقرير للمعلمة مع الملاحظات', recommend: 'تمت التوصية بالاعتماد', note: 'أضيفت الملاحظة', endorse: 'تم الاعتماد الإشرافي', archive: 'تمت الأرشفة', approve: 'تم الاعتماد النهائي بالتوقيع والختم' };
      toast.success(msg[v.kind]);
      setDialog(null);
      refresh();
    },
    onError: (e) => toast.error(e),
  });

  if (report.isError) return <ErrorState message={toArabicError(report.error)} />;
  if (!report.data || !program.data) return <Spinner />;
  const r = report.data;
  const p = program.data;
  const actions = availableActions({ status: r.status, isAuthor: r.author_id === profile?.id, role: profile!.role, perms: permissions });
  const has = (a: string) => actions.includes(a as never);
  const name = (uid: string | null) => people.data?.find((x) => x.id === uid)?.full_name ?? '—';
  const timeline = [
    ...(reviews.data ?? []).map((x) => ({ at: x.created_at, who: name(x.reviewer_id), role: x.reviewer_role, label: REVIEW_LABELS[x.action] ?? x.action, notes: x.notes, v: x.version })),
    ...(versions.data ?? []).filter((v) => v.reason !== 'approve').map((v) => ({ at: v.created_at, who: name(r.author_id), role: null, label: v.reason === 'submit' ? 'إرسال للمراجعة' : 'إعادة إرسال بعد التعديل', notes: null, v: v.version })),
  ].sort((a, b) => a.at.localeCompare(b.at));
  const vA = versions.data?.find((v) => v.id === cmp?.a);
  const vB = versions.data?.find((v) => v.id === cmp?.b);

  return (
    <div>
      <PageHeader icon={FileText} title={`تقرير: ${p.title}`} description={`${p.code} • المنفذة: ${name(r.author_id)}${r.version ? ` • النسخة ${r.version}` : ''}`}
        actions={<>
          {has('edit') && <Button icon={Pencil} onClick={() => nav(`/reports/${id}/edit`)}>تعديل</Button>}
          {has('submit') && <Button icon={Send} onClick={() => setDialog('submit')}>إرسال للمراجعة</Button>}
          {has('start_review') && <Button variant="secondary" icon={PlayCircle} onClick={() => act.mutate({ kind: 'start', text: '' })}>بدء المراجعة</Button>}
          {has('return') && <Button variant="danger" icon={Undo2} onClick={() => setDialog('return')}>إعادة للتعديل</Button>}
          {has('recommend') && <Button variant="success" icon={ThumbsUp} onClick={() => setDialog('recommend')}>توصية بالاعتماد</Button>}
          {has('approve') && <Button variant="gold" icon={BadgeCheck} onClick={() => setDialog('approve')}>اعتماد نهائي</Button>}
          {has('endorse') && <Button variant="secondary" icon={ShieldCheck} onClick={() => setDialog('endorse')}>اعتماد إشرافي</Button>}
          {has('note') && <Button variant="secondary" icon={MessageSquarePlus} onClick={() => setDialog('note')}>ملاحظة</Button>}
          {has('archive') && <Button variant="ghost" icon={Archive} onClick={() => setDialog('archive')}>أرشفة</Button>}
          {has('download_official') && <Link to={`/reports/${id}/official`} className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800"><Printer className="size-4" />النسخة الرسمية PDF</Link>}
          <Button variant="secondary" icon={FileSpreadsheet} onClick={() => exportExcel(`ملخص-${p.code}`, 'ملخص', [
            { header: 'البند', key: 'k', width: 28 }, { header: 'القيمة', key: 'v', width: 70 },
          ], [
            ['البرنامج', p.title], ['الرمز', p.code], ['المنفذة', name(r.author_id)], ['تاريخ التنفيذ', r.executed_on], ['المستفيدات', r.actual_beneficiaries],
            ['نسبة تحقق الأهداف', r.goals_achievement_pct], ['القياس القبلي', r.pre_score], ['القياس البعدي', r.post_score], ['الرضا', r.satisfaction],
            ['النتائج', r.results], ['التوصيات', r.recommendations], ['الحالة', r.status], ['النسخة', r.version], ['عدد الشواهد', attachments.data?.length ?? 0],
          ].map(([k, v], i) => ({ id: i, k, v: v ?? '' })), `ملخص تقرير ${p.title}`)}>ملخص Excel</Button>
        </>} />
      <div className="mb-4 flex flex-wrap items-center gap-2"><StatusBadge status={r.status} labels={settings.data?.status_labels} />
        {r.submitted_at && <span className="text-xs text-stone-500">أُرسل: {formatDateTime(r.submitted_at)}</span>}
        {r.approved_at && <span className="text-xs text-emerald-700">اعتُمد: {formatDateTime(r.approved_at)}</span>}
      </div>
      {r.status === 'returned' && r.return_reason && <div role="alert" className="mb-4 rounded-2xl bg-rose-50 p-4 text-sm ring-1 ring-rose-200"><b className="text-rose-800">سبب الإعادة: </b>{r.return_reason}</div>}
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <Card><ReportContent report={r} program={p} fieldName={fields.data?.find((f) => f.id === p.field_id)?.name} attachments={attachments.data} /></Card>
          <Card title={`الشواهد (${attachments.data?.length ?? 0})`}><AttachmentsEditor reportId={id} editable={false} /></Card>
        </div>
        <div className="space-y-4">
          <Card title="الاعتمادات والتوقيعات">
            {!approvals.data?.filter((a) => a.status === 'active').length ? <p className="text-sm text-stone-500">لا توجد اعتمادات بعد</p> : (
              <ul className="space-y-2 text-sm">{approvals.data.filter((a) => a.status === 'active').map((a) => (
                <li key={a.id} className="rounded-xl bg-emerald-50 p-3">
                  <b>{a.level === 'principal' ? 'اعتماد المديرة' : a.level === 'coordinator' ? 'توصية رائدة النشاط' : 'اعتماد إشرافي'}</b> — {a.approver_name}
                  <span className="block text-xs text-stone-600">{formatDateTime(a.created_at)} {a.signature_path ? '• موقّع إلكترونيًا' : ''}</span>
                  {a.notes && <span className="block text-xs">{a.notes}</span>}
                </li>
              ))}</ul>
            )}
          </Card>
          <Card title="السجل الزمني">
            {!timeline.length ? <p className="text-sm text-stone-500">لم يُرسل بعد</p> : (
              <ol className="relative space-y-3 border-s-2 border-brand-100 ps-4">{timeline.map((t, i) => (
                <li key={i} className="text-sm">
                  <span className="absolute -start-[7px] mt-1.5 size-3 rounded-full bg-brand-600" aria-hidden />
                  <b>{t.label}</b>{t.v ? ` (نسخة ${t.v})` : ''}<span className="block text-xs text-stone-500">{t.who}{t.role ? ` — ${ROLE_LABELS[t.role]}` : ''} • {formatDateTime(t.at)}</span>
                  {t.notes && <p className="mt-1 whitespace-pre-line rounded-lg bg-sand-50 p-2 text-xs">{t.notes}</p>}
                </li>
              ))}</ol>
            )}
          </Card>
          {(versions.data?.length ?? 0) > 1 && (
            <Card title="الإصدارات">
              <ul className="space-y-1 text-sm">{versions.data!.map((v) => <li key={v.id}>نسخة {v.version} — {v.reason === 'submit' ? 'إرسال' : v.reason === 'resubmit' ? 'إعادة إرسال' : 'نسخة معتمدة'} <span className="text-xs text-stone-500">{formatDateTime(v.created_at)}</span></li>)}</ul>
              <Button className="mt-3" size="sm" variant="secondary" icon={GitCompare} onClick={() => setCmp({ a: versions.data![0].id, b: versions.data![versions.data!.length - 1].id })}>مقارنة النسخ</Button>
            </Card>
          )}
        </div>
      </div>
      <ConfirmDialog open={dialog === 'submit'} onClose={() => setDialog(null)} onConfirm={() => act.mutate({ kind: 'submit', text: '' })} loading={act.isPending} title="إرسال للمراجعة" message="لن تتمكني من التعديل أثناء المراجعة." confirmLabel="إرسال" />
      <ConfirmDialog open={dialog === 'return'} onClose={() => setDialog(null)} onConfirm={(t) => act.mutate({ kind: 'return', text: t })} loading={act.isPending} danger reason="required" reasonLabel="سبب الإعادة والملاحظات للمعلمة" title="إعادة التقرير للتعديل" confirmLabel="إعادة للتعديل" />
      <ConfirmDialog open={dialog === 'recommend'} onClose={() => setDialog(null)} onConfirm={(t) => act.mutate({ kind: 'recommend', text: t })} loading={act.isPending} reason="optional" reasonLabel="ملاحظات (اختياري)" title="التوصية بالاعتماد" message="سيُضاف توقيعك الإلكتروني (إن كان مرفوعًا) ويُحال التقرير للمديرة." confirmLabel="توصية" />
      <ConfirmDialog open={dialog === 'approve'} onClose={() => setDialog(null)} onConfirm={(t) => act.mutate({ kind: 'approve', text: t })} loading={act.isPending} reason="optional" reasonLabel="ملاحظات الاعتماد (اختياري)" title="الاعتماد النهائي" message="سيُعتمد التقرير بتوقيعك وختم المدرسة، ولن يمكن تعديله بعد ذلك." confirmLabel="اعتماد نهائي" />
      <ConfirmDialog open={dialog === 'note'} onClose={() => setDialog(null)} onConfirm={(t) => act.mutate({ kind: 'note', text: t })} loading={act.isPending} reason="required" reasonLabel="الملاحظة" title="إضافة ملاحظة" confirmLabel="إضافة" />
      <ConfirmDialog open={dialog === 'endorse'} onClose={() => setDialog(null)} onConfirm={(t) => act.mutate({ kind: 'endorse', text: t })} loading={act.isPending} reason="required" reasonLabel="ملاحظة الاعتماد الإشرافي" title="اعتماد إشرافي" confirmLabel="اعتماد" />
      <ConfirmDialog open={dialog === 'archive'} onClose={() => setDialog(null)} onConfirm={() => act.mutate({ kind: 'archive', text: '' })} loading={act.isPending} title="أرشفة التقرير" message="سيبقى التقرير محفوظًا ويمكن عرضه وتنزيله." confirmLabel="أرشفة" />
      <Modal open={!!cmp} onClose={() => setCmp(null)} title="مقارنة النسخ" size="lg">
        {cmp && versions.data && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-2">
              <Select value={cmp.a} onChange={(e) => setCmp({ ...cmp, a: e.target.value })} aria-label="النسخة الأولى">{versions.data.map((v) => <option key={v.id} value={v.id}>نسخة {v.version} ({v.reason})</option>)}</Select>
              <Select value={cmp.b} onChange={(e) => setCmp({ ...cmp, b: e.target.value })} aria-label="النسخة الثانية">{versions.data.map((v) => <option key={v.id} value={v.id}>نسخة {v.version} ({v.reason})</option>)}</Select>
            </div>
            {vA && vB && (() => {
              const d = diffSnapshots(vA.snapshot, vB.snapshot);
              return !d.length ? <p className="text-sm text-stone-500">لا توجد فروق بين النسختين</p> : (
                <table className="w-full text-sm"><thead><tr className="bg-sand-100 text-xs"><th className="p-2 text-start">الحقل</th><th className="p-2 text-start">قبل</th><th className="p-2 text-start">بعد</th></tr></thead>
                  <tbody className="divide-y divide-stone-100">{d.map((x) => <tr key={x.key} className="align-top"><td className="p-2 font-semibold">{x.label}</td><td className="whitespace-pre-line bg-rose-50/50 p-2">{x.before}</td><td className="whitespace-pre-line bg-emerald-50/50 p-2">{x.after}</td></tr>)}</tbody></table>
              );
            })()}
          </div>
        )}
      </Modal>
    </div>
  );
}
