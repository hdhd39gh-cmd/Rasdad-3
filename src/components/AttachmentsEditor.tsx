// شواهد التقرير: رفع صور متعددة (مضغوطة) وPDF وفيديو قصير وروابط، مع وصف لكل شاهد
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Trash2, Link2, FileText, Video, Eye } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { unwrap } from '@/lib/errors';
import type { Attachment } from '@/lib/types';
import { useAuth } from '@/auth/AuthProvider';
import { useSettings } from '@/hooks/useLookups';
import { uploadFile, openSigned } from '@/lib/storage';
import { EVIDENCE_CATEGORIES, formatBytes, safeDisplayName } from '@/lib/files';
import { safeUrl, plainText } from '@/lib/sanitize';
import { FileUploader, type ReadyFile } from './ui/FileUploader';
import { SignedImage } from './ui/SignedImage';
import { Button, Input, Spinner } from './ui/ui';
import { useToast } from './ui/Toast';

export function useAttachments(reportId: string) {
  return useQuery({
    queryKey: ['attachments', reportId],
    queryFn: async () => unwrap(await supabase.from('attachments').select('*').eq('report_id', reportId).eq('status', 'active').order('sort_order').order('created_at')) as Attachment[],
  });
}

export function AttachmentsEditor({ reportId, editable }: { reportId: string; editable: boolean }) {
  const { profile } = useAuth();
  const settings = useSettings();
  const toast = useToast();
  const qc = useQueryClient();
  const q = useAttachments(reportId);
  const [link, setLink] = useState({ url: '', caption: '' });
  const [progress, setProgress] = useState<string | null>(null);
  const refresh = () => qc.invalidateQueries({ queryKey: ['attachments', reportId] });

  async function onFiles(files: ReadyFile[]) {
    let done = 0;
    for (const f of files) {
      setProgress(`جارٍ رفع ${done + 1} من ${files.length}…`);
      try {
        const path = await uploadFile('report-evidence', `${reportId}/${profile!.id}`, f.file, f.ext);
        const kind = f.category === 'image' ? 'image' : f.category === 'pdf' ? 'pdf' : f.category === 'video' ? 'video' : 'document';
        const { error } = await supabase.from('attachments').insert({
          report_id: reportId, kind, storage_path: path, display_name: safeDisplayName(f.file.name), mime_type: f.file.type, size_bytes: f.file.size,
          sort_order: (q.data?.length ?? 0) + done,
        });
        if (error) { await supabase.storage.from('report-evidence').remove([path]); throw error; }
        done++;
      } catch (e) { toast.error(e); }
    }
    setProgress(null);
    if (done) toast.success(`تم رفع ${done} شاهد`);
    refresh();
  }

  const addLink = useMutation({
    mutationFn: async () => {
      const url = safeUrl(link.url);
      if (!url) throw new Error('الرابط يجب أن يبدأ بـ https://');
      unwrap(await supabase.from('attachments').insert({ report_id: reportId, kind: 'link', url, caption: plainText(link.caption) || null, display_name: url.slice(0, 200) }));
    },
    onSuccess: () => { setLink({ url: '', caption: '' }); refresh(); },
    onError: (e) => toast.error(e),
  });
  const caption = useMutation({
    mutationFn: async ({ id, value }: { id: string; value: string }) => unwrap(await supabase.from('attachments').update({ caption: plainText(value).slice(0, 500) || null }).eq('id', id)),
    onError: (e) => toast.error(e),
  });
  const remove = useMutation({
    mutationFn: async (a: Attachment) => {
      unwrap(await supabase.from('attachments').delete().eq('id', a.id));
      if (a.storage_path) await supabase.storage.from('report-evidence').remove([a.storage_path]);
    },
    onSuccess: () => { toast.success('تم حذف الشاهد'); refresh(); },
    onError: (e) => toast.error(e),
  });

  return (
    <div className="space-y-4">
      {editable && (
        <>
          <FileUploader categories={EVIDENCE_CATEGORIES} maxMb={settings.data?.max_upload_mb ?? 10} maxVideoMb={settings.data?.max_video_mb ?? 40}
            onReady={onFiles} onErrors={(errs) => errs.forEach((e) => toast.error(e))} label="صوري الشواهد أو اختاري عدة صور دفعة واحدة" />
          {progress && <p role="status" className="text-sm font-semibold text-brand-700">{progress}</p>}
          <form className="flex flex-col gap-2 sm:flex-row" onSubmit={(e) => { e.preventDefault(); addLink.mutate(); }}>
            <Input dir="ltr" placeholder="https:// رابط شاهد (فيديو، مستند…)" value={link.url} onChange={(e) => setLink((l) => ({ ...l, url: e.target.value }))} aria-label="رابط الشاهد" />
            <Input placeholder="وصف الرابط" value={link.caption} maxLength={500} onChange={(e) => setLink((l) => ({ ...l, caption: e.target.value }))} aria-label="وصف الرابط" />
            <Button type="submit" variant="secondary" icon={Link2} loading={addLink.isPending} disabled={!link.url}>إضافة</Button>
          </form>
        </>
      )}
      {q.isLoading ? <Spinner /> : !q.data?.length ? <p className="text-center text-sm text-stone-500">لا توجد شواهد بعد</p> : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {q.data.map((a) => (
            <li key={a.id} className="overflow-hidden rounded-2xl bg-white ring-1 ring-stone-200">
              {a.kind === 'image' ? <SignedImage bucket="report-evidence" path={a.storage_path} alt={a.caption ?? 'شاهد'} className="aspect-[4/3] w-full" onClick={() => openSigned('report-evidence', a.storage_path!).catch(toast.error)} />
                : <button type="button" className="grid aspect-[4/3] w-full place-items-center bg-sand-100 text-brand-700" aria-label="معاينة الشاهد"
                    onClick={() => a.kind === 'link' ? window.open(safeUrl(a.url) ?? '#', '_blank', 'noopener,noreferrer') : openSigned('report-evidence', a.storage_path!).catch(toast.error)}>
                    {a.kind === 'video' ? <Video className="size-8" /> : a.kind === 'link' ? <Link2 className="size-8" /> : <FileText className="size-8" />}
                    <span className="px-2 text-[11px] text-stone-600">{a.kind === 'link' ? 'رابط' : formatBytes(a.size_bytes)}</span>
                  </button>}
              <div className="space-y-1 p-2">
                {editable ? (
                  <Input defaultValue={a.caption ?? ''} placeholder="وصف الشاهد" maxLength={500} className="py-1.5 text-xs" aria-label="وصف الشاهد"
                    onBlur={(e) => e.target.value !== (a.caption ?? '') && caption.mutate({ id: a.id, value: e.target.value })} />
                ) : <p className="line-clamp-2 text-xs text-stone-700">{a.caption ?? a.display_name}</p>}
                <div className="flex justify-between">
                  {a.kind !== 'image' && a.storage_path && <Button size="sm" variant="ghost" icon={Eye} onClick={() => openSigned('report-evidence', a.storage_path!).catch(toast.error)} aria-label="معاينة" />}
                  {editable && <Button size="sm" variant="ghost" icon={Trash2} className="text-rose-700" onClick={() => remove.mutate(a)} aria-label="حذف الشاهد" />}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
