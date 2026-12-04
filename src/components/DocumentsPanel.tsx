// لوحة ملفات عامة (مكتبة/خطة/برنامج/ملف معلمة/مؤشر): رفع، روابط، معاينة، تنزيل، إعادة تسمية، أرشفة — وفق RLS
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Archive, Download, Eye, FileText, Link2, Pencil, Image as ImageIcon, FileSpreadsheet, ArchiveRestore } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { unwrap } from '@/lib/errors';
import type { DocumentRow } from '@/lib/types';
import { FileUploader, type ReadyFile } from './ui/FileUploader';
import { Button, Input, Spinner, cx } from './ui/ui';
import { Modal } from './ui/Modal';
import { useToast } from './ui/Toast';
import { uploadFile, openSigned } from '@/lib/storage';
import { LIBRARY_CATEGORIES, formatBytes, safeDisplayName } from '@/lib/files';
import { safeUrl } from '@/lib/sanitize';
import { formatGregorian } from '@/lib/dates';
import { useAuth } from '@/auth/AuthProvider';
import { useSettings } from '@/hooks/useLookups';

export type DocScope =
  | { kind: 'folder'; id: string } | { kind: 'plan'; id: string } | { kind: 'program'; id: string }
  | { kind: 'teacher'; id: string } | { kind: 'indicator'; id: string };

const COLUMN: Record<DocScope['kind'], keyof DocumentRow> = { folder: 'folder_id', plan: 'plan_id', program: 'program_id', teacher: 'teacher_id', indicator: 'indicator_id' };
const PREFIX: Record<DocScope['kind'], string> = { folder: 'library', plan: 'plan', program: 'program', teacher: 'teacher', indicator: 'indicator' };

function iconFor(d: DocumentRow) {
  if (d.kind === 'link') return Link2;
  if (d.mime_type?.startsWith('image/')) return ImageIcon;
  if (d.mime_type?.includes('sheet') || d.mime_type?.includes('excel')) return FileSpreadsheet;
  return FileText;
}

export function DocumentsPanel({ scope, canEdit, onAdded }: { scope: DocScope; canEdit: boolean; onAdded?: (doc: DocumentRow) => void }) {
  const { profile } = useAuth();
  const settings = useSettings();
  const toast = useToast();
  const qc = useQueryClient();
  const [showArchived, setShowArchived] = useState(false);
  const [rename, setRename] = useState<DocumentRow | null>(null);
  const [newTitle, setNewTitle] = useState('');
  const [link, setLink] = useState({ url: '', title: '' });
  const key = ['documents', scope.kind, scope.id, showArchived];

  const q = useQuery({
    queryKey: key,
    queryFn: async () => {
      let qb = supabase.from('documents').select('*').eq(COLUMN[scope.kind], scope.id).order('created_at', { ascending: false }).limit(500);
      qb = qb.eq('status', showArchived ? 'archived' : 'active');
      return unwrap(await qb) as DocumentRow[];
    },
  });
  const invalidate = () => qc.invalidateQueries({ queryKey: ['documents', scope.kind, scope.id] });

  const base = { [COLUMN[scope.kind]]: scope.id } as Partial<DocumentRow>;
  async function onFiles(files: ReadyFile[]) {
    let ok = 0;
    for (const f of files) {
      try {
        const path = await uploadFile('activity-documents', `${PREFIX[scope.kind]}/${scope.id}/${profile!.id}`, f.file, f.ext);
        const { data, error } = await supabase.from('documents').insert({
          ...base, title: safeDisplayName(f.file.name.replace(/\.[^.]+$/, '')), kind: 'file', storage_path: path, mime_type: f.file.type, size_bytes: f.file.size,
        }).select().single();
        if (error) { await supabase.storage.from('activity-documents').remove([path]); throw error; }
        onAdded?.(data as DocumentRow);
        ok++;
      } catch (e) { toast.error(e); }
    }
    if (ok) toast.success(`تم رفع ${ok} ملف`);
    invalidate();
  }

  const addLink = useMutation({
    mutationFn: async () => {
      const url = safeUrl(link.url);
      if (!url) throw new Error('الرابط يجب أن يبدأ بـ https://');
      const { data, error } = await supabase.from('documents').insert({ ...base, title: safeDisplayName(link.title || url), kind: 'link', url }).select().single();
      if (error) throw error;
      return data as DocumentRow;
    },
    onSuccess: (d) => { toast.success('تمت إضافة الرابط'); setLink({ url: '', title: '' }); onAdded?.(d); invalidate(); },
    onError: (e) => toast.error(e),
  });
  const update = useMutation({
    mutationFn: async (p: { id: string; patch: Partial<DocumentRow> }) => unwrap(await supabase.from('documents').update(p.patch).eq('id', p.id)),
    onSuccess: () => { toast.success('تم الحفظ'); invalidate(); setRename(null); },
    onError: (e) => toast.error(e),
  });

  async function open(d: DocumentRow, download = false) {
    try {
      if (d.kind === 'link') { const u = safeUrl(d.url); if (u) window.open(u, '_blank', 'noopener,noreferrer'); return; }
      await openSigned('activity-documents', d.storage_path!, download ? `${d.title}.${d.storage_path!.split('.').pop()}` : undefined);
    } catch (e) { toast.error(e); }
  }

  return (
    <div className="space-y-4">
      {canEdit && !showArchived && (
        <div className="grid gap-3 lg:grid-cols-2">
          <FileUploader categories={LIBRARY_CATEGORIES} maxMb={settings.data?.max_upload_mb ?? 10} onReady={onFiles} onErrors={(errs) => errs.forEach((x) => toast.error(x))} />
          <form className="space-y-2 rounded-2xl bg-sand-50 p-4" onSubmit={(e) => { e.preventDefault(); addLink.mutate(); }}>
            <p className="text-sm font-bold text-stone-700">إضافة رابط (بوابة عين، Google Drive، ...)</p>
            <Input placeholder="https://" dir="ltr" value={link.url} onChange={(e) => setLink((l) => ({ ...l, url: e.target.value }))} aria-label="الرابط" />
            <Input placeholder="عنوان الرابط" value={link.title} onChange={(e) => setLink((l) => ({ ...l, title: e.target.value }))} aria-label="عنوان الرابط" maxLength={200} />
            <Button type="submit" size="sm" icon={Link2} loading={addLink.isPending} disabled={!link.url}>إضافة الرابط</Button>
          </form>
        </div>
      )}
      <div className="flex justify-end">
        <button type="button" className="text-xs font-semibold text-stone-500 hover:text-brand-700" onClick={() => setShowArchived((s) => !s)}>
          {showArchived ? 'عرض الملفات النشطة' : 'عرض المؤرشفة'}
        </button>
      </div>
      {q.isLoading ? <Spinner /> : !q.data?.length ? <p className="py-6 text-center text-sm text-stone-500">لا توجد ملفات</p> : (
        <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {q.data.map((d) => {
            const I = iconFor(d);
            return (
              <li key={d.id} className={cx('flex items-start gap-3 rounded-2xl bg-white p-3 ring-1 ring-stone-200', d.status === 'archived' && 'opacity-70')}>
                <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700"><I className="size-5" aria-hidden /></div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-stone-800" title={d.title}>{d.title}</p>
                  <p className="text-[11px] text-stone-500">{d.kind === 'link' ? 'رابط' : formatBytes(d.size_bytes)} • {formatGregorian(d.created_at)}</p>
                  <div className="mt-2 flex flex-wrap gap-1">
                    <Button size="sm" variant="ghost" icon={Eye} onClick={() => open(d)}>معاينة</Button>
                    {d.kind === 'file' && <Button size="sm" variant="ghost" icon={Download} onClick={() => open(d, true)}>تنزيل</Button>}
                    {canEdit && <Button size="sm" variant="ghost" icon={Pencil} onClick={() => { setRename(d); setNewTitle(d.title); }} aria-label="إعادة تسمية" />}
                    {canEdit && (d.status === 'active'
                      ? <Button size="sm" variant="ghost" icon={Archive} onClick={() => update.mutate({ id: d.id, patch: { status: 'archived' } })} aria-label="أرشفة" />
                      : <Button size="sm" variant="ghost" icon={ArchiveRestore} onClick={() => update.mutate({ id: d.id, patch: { status: 'active' } })} aria-label="استعادة" />)}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <Modal open={!!rename} onClose={() => setRename(null)} title="إعادة تسمية" size="sm" footer={<>
        <Button variant="secondary" onClick={() => setRename(null)}>إلغاء</Button>
        <Button loading={update.isPending} disabled={newTitle.trim().length < 1} onClick={() => rename && update.mutate({ id: rename.id, patch: { title: safeDisplayName(newTitle) } })}>حفظ</Button>
      </>}>
        <Input value={newTitle} onChange={(e) => setNewTitle(e.target.value)} maxLength={200} aria-label="الاسم الجديد" />
      </Modal>
    </div>
  );
}
