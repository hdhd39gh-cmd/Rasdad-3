// تفاصيل المؤشر: البرامج المرتبطة، الشواهد من التقارير أو الملفات أو الروابط، والمعاينة
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Eye, Link2, Trash2, Plus } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { unwrap } from '@/lib/errors';
import type { Indicator, IndicatorEvidence } from '@/lib/types';
import { Button, Input, KeyValue, LevelBadge, ProgressBar, Select } from './ui/ui';
import { DocumentsPanel } from './DocumentsPanel';
import { useToast } from './ui/Toast';
import { openSigned } from '@/lib/storage';
import { safeUrl, plainText } from '@/lib/sanitize';
import { formatBoth, formatDateTime } from '@/lib/dates';

type EvRow = IndicatorEvidence & { documents: { storage_path: string | null; url: string | null; title: string } | null; attachments: { storage_path: string | null; url: string | null } | null };

export function IndicatorDetail({ indicator: ind, canManage, canAddEvidence }: { indicator: Indicator; canManage: boolean; canAddEvidence: boolean }) {
  const toast = useToast();
  const qc = useQueryClient();
  const [prog, setProg] = useState('');
  const [rep, setRep] = useState('');
  const [link, setLink] = useState({ url: '', title: '' });
  const ev = useQuery({ queryKey: ['ind-evidence', ind.id], queryFn: async () => unwrap(await supabase.from('indicator_evidence').select('*, documents(storage_path, url, title), attachments(storage_path, url)').eq('indicator_id', ind.id).eq('status', 'active').order('created_at', { ascending: false })) as unknown as EvRow[] });
  const progs = useQuery({ queryKey: ['ind-programs', ind.id], queryFn: async () => unwrap(await supabase.from('indicator_programs').select('program_id, programs(id, title, code)').eq('indicator_id', ind.id)) as unknown as { program_id: string; programs: { id: string; title: string; code: string } }[] });
  const allPrograms = useQuery({ queryKey: ['programs-lookup'], enabled: canManage, queryFn: async () => unwrap(await supabase.from('programs').select('id, title').neq('status', 'archived').order('title')) as { id: string; title: string }[] });
  const reports = useQuery({ queryKey: ['approved-reports-lookup'], enabled: canAddEvidence, queryFn: async () => unwrap(await supabase.from('v_reports').select('id, program_title').in('status', ['approved', 'archived', 'recommended', 'submitted', 'under_review']).order('updated_at', { ascending: false }).limit(300)) as { id: string; program_title: string }[] });
  const inval = () => { ['ind-evidence', 'ind-programs', 'indicators'].forEach((k) => qc.invalidateQueries({ queryKey: [k] })); };

  const linkProgram = useMutation({
    mutationFn: async () => unwrap(await supabase.from('indicator_programs').insert({ indicator_id: ind.id, program_id: prog })),
    onSuccess: () => { setProg(''); inval(); }, onError: (e) => toast.error(e),
  });
  const unlinkProgram = useMutation({
    mutationFn: async (pid: string) => unwrap(await supabase.from('indicator_programs').delete().eq('indicator_id', ind.id).eq('program_id', pid)),
    onSuccess: inval, onError: (e) => toast.error(e),
  });
  const addEvidence = useMutation({
    mutationFn: async (row: Partial<IndicatorEvidence>) => unwrap(await supabase.from('indicator_evidence').insert({ indicator_id: ind.id, ...row })),
    onSuccess: () => { toast.success('أضيف الشاهد'); setRep(''); setLink({ url: '', title: '' }); inval(); }, onError: (e) => toast.error(e),
  });
  const removeEvidence = useMutation({
    mutationFn: async (eid: string) => unwrap(await supabase.from('indicator_evidence').update({ status: 'archived' }).eq('id', eid)),
    onSuccess: inval, onError: (e) => toast.error(e),
  });

  async function preview(e: EvRow) {
    try {
      if (e.report_id && !e.attachment_id) { window.location.assign(`/reports/${e.report_id}`); return; }
      const url = e.url ?? e.documents?.url ?? e.attachments?.url;
      if (url) { const u = safeUrl(url); if (u) window.open(u, '_blank', 'noopener,noreferrer'); return; }
      if (e.documents?.storage_path) await openSigned('activity-documents', e.documents.storage_path);
      else if (e.attachments?.storage_path) await openSigned('report-evidence', e.attachments.storage_path);
    } catch (err) { toast.error(err); }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2"><LevelBadge level={ind.level} /><span className="text-xs text-stone-500">آخر تحديث: {formatDateTime(ind.updated_at)}</span></div>
      <ProgressBar value={ind.progress} />
      <KeyValue items={[
        { label: 'المعيار', value: ind.standard }, { label: 'المجال', value: ind.domain }, { label: 'نص المؤشر', value: ind.text },
        { label: 'المطلوب', value: ind.requirement }, { label: 'المسؤولة', value: ind.responsible_name }, { label: 'موعد الاستحقاق', value: formatBoth(ind.due_date) },
        { label: 'ملاحظات', value: ind.notes },
      ]} />
      <section>
        <h3 className="mb-2 text-sm font-bold text-brand-900">البرامج المرتبطة</h3>
        <ul className="mb-2 space-y-1 text-sm">{progs.data?.map((p) => (
          <li key={p.program_id} className="flex items-center justify-between rounded-lg bg-sand-50 px-3 py-1.5">
            <Link to={`/programs/${p.program_id}`} className="font-semibold text-brand-800 hover:underline">{p.programs.title}</Link>
            {canManage && <Button size="sm" variant="ghost" icon={Trash2} aria-label="إلغاء الربط" onClick={() => unlinkProgram.mutate(p.program_id)} />}
          </li>
        ))}{!progs.data?.length && <li className="text-stone-500">لا توجد برامج مرتبطة</li>}</ul>
        {canManage && (
          <div className="flex gap-2">
            <Select value={prog} onChange={(e) => setProg(e.target.value)} aria-label="اختيار برنامج"><option value="">— ربط برنامج —</option>{allPrograms.data?.filter((p) => !progs.data?.some((x) => x.program_id === p.id)).map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}</Select>
            <Button icon={Plus} disabled={!prog} loading={linkProgram.isPending} onClick={() => linkProgram.mutate()}>ربط</Button>
          </div>
        )}
      </section>
      <section>
        <h3 className="mb-2 text-sm font-bold text-brand-900">الشواهد ({ev.data?.length ?? 0})</h3>
        <ul className="mb-3 space-y-1 text-sm">{ev.data?.map((e) => (
          <li key={e.id} className="flex items-center justify-between gap-2 rounded-lg bg-sand-50 px-3 py-1.5">
            <span>{e.title}<span className="block text-[11px] text-stone-500">{e.report_id ? 'من تقرير تنفيذ' : e.document_id ? 'ملف مرفوع' : 'رابط'} • {formatDateTime(e.created_at)}</span></span>
            <span className="flex gap-1">
              <Button size="sm" variant="ghost" icon={Eye} onClick={() => preview(e)}>عرض</Button>
              {canManage && <Button size="sm" variant="ghost" icon={Trash2} aria-label="إزالة الشاهد" onClick={() => removeEvidence.mutate(e.id)} />}
            </span>
          </li>
        ))}</ul>
        {canAddEvidence && (
          <div className="space-y-3 rounded-2xl bg-white p-3 ring-1 ring-stone-200">
            <div className="flex gap-2">
              <Select value={rep} onChange={(e) => setRep(e.target.value)} aria-label="ربط تقرير"><option value="">— شاهد من تقرير تنفيذ —</option>{reports.data?.map((r) => <option key={r.id} value={r.id}>{r.program_title}</option>)}</Select>
              <Button disabled={!rep} onClick={() => addEvidence.mutate({ report_id: rep, title: `تقرير: ${reports.data?.find((r) => r.id === rep)?.program_title ?? ''}`.slice(0, 200) })}>ربط</Button>
            </div>
            <form className="flex flex-col gap-2 sm:flex-row" onSubmit={(e) => { e.preventDefault(); const u = safeUrl(link.url); if (!u) { toast.error('الرابط يجب أن يبدأ بـ https://'); return; } addEvidence.mutate({ url: u, title: plainText(link.title || u).slice(0, 200) }); }}>
              <Input dir="ltr" placeholder="https://" value={link.url} onChange={(e) => setLink({ ...link, url: e.target.value })} aria-label="رابط شاهد" />
              <Input placeholder="عنوان الشاهد" value={link.title} onChange={(e) => setLink({ ...link, title: e.target.value })} aria-label="عنوان الشاهد" />
              <Button type="submit" variant="secondary" icon={Link2}>رابط</Button>
            </form>
            <DocumentsPanel scope={{ kind: 'indicator', id: ind.id }} canEdit onAdded={(d) => addEvidence.mutate({ document_id: d.id, title: d.title })} />
          </div>
        )}
      </section>
    </div>
  );
}
