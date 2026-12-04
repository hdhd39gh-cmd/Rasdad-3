// الشواهد والمرفقات: مكتبة ملفات النشاط (مجلدات) + معرض شواهد التقارير
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient, keepPreviousData } from '@tanstack/react-query';
import { Images, FolderPlus, Search, Folder as FolderI, FolderKanban, CalendarRange, Flag, Table, CalendarDays, Presentation, Users, Trophy, Award, Notebook, BookOpen, Landmark, Rocket, Home, HeartHandshake, BarChart, BadgeCheck, type LucideIcon } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { unwrap, toArabicError } from '@/lib/errors';
import type { Folder } from '@/lib/types';
import { useAuth } from '@/auth/AuthProvider';
import { P } from '@/lib/permissions';
import { Button, ErrorState, Field, Input, PageHeader, Select, Spinner, Tabs, Textarea, EmptyState } from '@/components/ui/ui';
import { Modal } from '@/components/ui/Modal';
import { SignedImage } from '@/components/ui/SignedImage';
import { useToast } from '@/components/ui/Toast';
import { useFields } from '@/hooks/useLookups';
import { useDebounce } from '@/hooks/useDebounce';
import { openSigned } from '@/lib/storage';
import { safeUrl, plainText } from '@/lib/sanitize';
import { formatGregorian } from '@/lib/dates';

// أيقونات المجلدات (تحميل صريح لتقليل حجم الحزمة)
const FOLDER_ICONS: Record<string, LucideIcon> = {
  'folder-kanban': FolderKanban, 'calendar-range': CalendarRange, flag: Flag, table: Table, 'calendar-days': CalendarDays,
  presentation: Presentation, users: Users, trophy: Trophy, award: Award, notebook: Notebook, 'book-open': BookOpen,
  landmark: Landmark, rocket: Rocket, home: Home, 'heart-handshake': HeartHandshake, 'bar-chart': BarChart, 'badge-check': BadgeCheck,
};
function FolderIcon({ name }: { name: string }) {
  const I = FOLDER_ICONS[name] ?? FolderI;
  return <I className="size-6" aria-hidden />;
}

interface EvidenceRow { id: string; report_id: string; kind: string; storage_path: string | null; url: string | null; caption: string | null; display_name: string | null; program_title: string; program_code: string; author_name: string | null; field_name: string | null; report_status: string; created_at: string }

export default function EvidencePage() {
  const { can } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();
  const fields = useFields();
  const [tab, setTab] = useState<'library' | 'evidence'>('library');
  const [folderModal, setFolderModal] = useState<Partial<Folder> | null>(null);
  const [field, setField] = useState('');
  const [kind, setKind] = useState('');
  const [text, setText] = useState('');
  const search = useDebounce(text);
  const [page, setPage] = useState(0);

  const folders = useQuery({
    queryKey: ['folders'],
    queryFn: async () => {
      const f = unwrap(await supabase.from('folders').select('*').is('parent_id', null).order('sort_order')) as Folder[];
      const counts = unwrap(await supabase.from('documents').select('folder_id').eq('status', 'active').not('folder_id', 'is', null)) as { folder_id: string }[];
      const m = new Map<string, number>();
      counts.forEach((c) => m.set(c.folder_id, (m.get(c.folder_id) ?? 0) + 1));
      return f.map((x) => ({ ...x, count: m.get(x.id) ?? 0 }));
    },
  });
  const evidence = useQuery({
    queryKey: ['evidence', field, kind, search, page], enabled: tab === 'evidence', placeholderData: keepPreviousData,
    queryFn: async () => {
      let q = supabase.from('v_evidence').select('*', { count: 'exact' });
      if (field) q = q.eq('field_id', field);
      if (kind) q = q.eq('kind', kind);
      if (search) { const s = search.replace(/[%,()]/g, ' ').trim(); if (s) q = q.or(`program_title.ilike.%${s}%,caption.ilike.%${s}%,author_name.ilike.%${s}%`); }
      const res = await q.order('created_at', { ascending: false }).range(page * 24, page * 24 + 23);
      return { rows: unwrap(res) as EvidenceRow[], total: res.count ?? 0 };
    },
  });
  const saveFolder = useMutation({
    mutationFn: async (f: Partial<Folder>) => {
      const row = { name: plainText(f.name).slice(0, 120), description: plainText(f.description) || null, teacher_visible: f.teacher_visible ?? true, sort_order: f.sort_order ?? 100 };
      if (row.name.length < 2) throw new Error('اسم المجلد قصير');
      unwrap(f.id ? await supabase.from('folders').update(row).eq('id', f.id) : await supabase.from('folders').insert(row));
    },
    onSuccess: () => { toast.success('تم حفظ المجلد'); setFolderModal(null); qc.invalidateQueries({ queryKey: ['folders'] }); },
    onError: (e) => toast.error(e),
  });
  const archiveFolder = useMutation({
    mutationFn: async (f: Folder) => unwrap(await supabase.from('folders').update({ status: f.status === 'active' ? 'archived' : 'active' }).eq('id', f.id)),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['folders'] }),
    onError: (e) => toast.error(e),
  });

  return (
    <div>
      <PageHeader icon={Images} title="الشواهد والمرفقات" description="مكتبة ملفات النشاط المرتبة في مجلدات، وكل شواهد التقارير في مكان واحد"
        actions={tab === 'library' && can(P.foldersManage) && <Button icon={FolderPlus} onClick={() => setFolderModal({ teacher_visible: true })}>مجلد جديد</Button>} />
      <Tabs value={tab} onChange={setTab} tabs={[{ key: 'library', label: 'مكتبة ملفات النشاط' }, { key: 'evidence', label: 'شواهد التقارير' }]} />
      {tab === 'library' ? (
        folders.isError ? <ErrorState message={toArabicError(folders.error)} /> : !folders.data ? <Spinner /> : (
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
            {folders.data.map((f) => (
              <div key={f.id} className={`group relative rounded-2xl bg-white p-4 shadow-sm ring-1 ring-stone-200 hover:ring-brand-300 ${f.status === 'archived' ? 'opacity-60' : ''}`}>
                <Link to={`/evidence/folders/${f.id}`} className="flex flex-col gap-2 focus-visible:outline-none">
                  <div className="grid size-12 place-items-center rounded-xl bg-gold-50 text-gold-700"><FolderIcon name={f.icon} /></div>
                  <p className="font-bold leading-6 text-stone-800">{f.name}</p>
                  <p className="text-xs text-stone-500">{f.count} ملف{f.status === 'archived' ? ' • مؤرشف' : ''}{!f.teacher_visible ? ' • للإدارة فقط' : ''}</p>
                </Link>
                {can(P.foldersManage) && (
                  <div className="mt-2 flex gap-1">
                    <Button size="sm" variant="ghost" onClick={() => setFolderModal(f)}>تعديل</Button>
                    <Button size="sm" variant="ghost" onClick={() => archiveFolder.mutate(f)}>{f.status === 'active' ? 'أرشفة' : 'استعادة'}</Button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )
      ) : (
        <>
          <div className="mb-4 grid gap-2 sm:grid-cols-4">
            <div className="relative sm:col-span-2"><Search className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-stone-400" aria-hidden />
              <Input className="pr-9" placeholder="بحث بالبرنامج أو الوصف أو المعلمة" value={text} onChange={(e) => { setText(e.target.value); setPage(0); }} aria-label="بحث" /></div>
            <Select value={field} onChange={(e) => { setField(e.target.value); setPage(0); }} aria-label="المجال"><option value="">كل المجالات</option>{fields.data?.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</Select>
            <Select value={kind} onChange={(e) => { setKind(e.target.value); setPage(0); }} aria-label="النوع"><option value="">كل الأنواع</option><option value="image">صور</option><option value="pdf">PDF</option><option value="video">فيديو</option><option value="link">روابط</option></Select>
          </div>
          {evidence.isError ? <ErrorState message={toArabicError(evidence.error)} /> : !evidence.data ? <Spinner /> : !evidence.data.rows.length ? <EmptyState icon={Images} title="لا توجد شواهد" /> : (
            <>
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
                {evidence.data.rows.map((e) => (
                  <li key={e.id} className="overflow-hidden rounded-2xl bg-white ring-1 ring-stone-200">
                    {e.kind === 'image' ? <SignedImage bucket="report-evidence" path={e.storage_path} alt={e.caption ?? e.program_title} className="aspect-square w-full" onClick={() => openSigned('report-evidence', e.storage_path!).catch(toast.error)} />
                      : <button type="button" className="grid aspect-square w-full place-items-center bg-sand-100 text-sm font-semibold text-brand-700"
                          onClick={() => e.kind === 'link' ? window.open(safeUrl(e.url) ?? '#', '_blank', 'noopener,noreferrer') : openSigned('report-evidence', e.storage_path!).catch(toast.error)}>{e.kind === 'link' ? 'رابط' : e.kind === 'video' ? 'فيديو' : 'PDF'}</button>}
                    <div className="p-2 text-xs">
                      <Link to={`/reports/${e.report_id}`} className="line-clamp-1 font-bold text-brand-800 hover:underline">{e.program_title}</Link>
                      <p className="line-clamp-1 text-stone-500">{e.caption ?? e.author_name}</p>
                      <p className="text-stone-400">{formatGregorian(e.created_at)}</p>
                    </div>
                  </li>
                ))}
              </ul>
              {evidence.data.total > 24 && (
                <div className="mt-4 flex items-center justify-center gap-2 text-sm">
                  <Button size="sm" variant="secondary" disabled={page === 0} onClick={() => setPage(page - 1)}>السابق</Button>
                  <span>{page + 1} / {Math.ceil(evidence.data.total / 24)}</span>
                  <Button size="sm" variant="secondary" disabled={(page + 1) * 24 >= evidence.data.total} onClick={() => setPage(page + 1)}>التالي</Button>
                </div>
              )}
            </>
          )}
        </>
      )}
      <Modal open={!!folderModal} onClose={() => setFolderModal(null)} title={folderModal?.id ? 'تعديل المجلد' : 'مجلد جديد'} size="sm" footer={<>
        <Button variant="secondary" onClick={() => setFolderModal(null)}>إلغاء</Button>
        <Button loading={saveFolder.isPending} onClick={() => folderModal && saveFolder.mutate(folderModal)}>حفظ</Button>
      </>}>
        {folderModal && (
          <div className="space-y-3">
            <Field label="اسم المجلد" required>{(p) => <Input {...p} value={folderModal.name ?? ''} maxLength={120} onChange={(e) => setFolderModal({ ...folderModal, name: e.target.value })} />}</Field>
            <Field label="الوصف">{(p) => <Textarea {...p} value={folderModal.description ?? ''} maxLength={500} onChange={(e) => setFolderModal({ ...folderModal, description: e.target.value })} />}</Field>
            <Field label="الترتيب">{(p) => <Input {...p} type="number" value={folderModal.sort_order ?? 100} onChange={(e) => setFolderModal({ ...folderModal, sort_order: Number(e.target.value) })} />}</Field>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="accent-brand-700" checked={folderModal.teacher_visible ?? true} onChange={(e) => setFolderModal({ ...folderModal, teacher_visible: e.target.checked })} /> مرئي للمعلمات</label>
          </div>
        )}
      </Modal>
    </div>
  );
}
