// منطقة رفع متعددة الملفات: تحقق كامل (امتداد/MIME/توقيع/حجم) وضغط الصور قبل الرفع
import { useRef, useState } from 'react';
import { UploadCloud } from 'lucide-react';
import { validateFile, compressImage, type FileCategory } from '@/lib/files';
import { cx } from './ui';

export interface ReadyFile { file: File; category: FileCategory; ext: string }

const ACCEPT: Record<FileCategory, string> = {
  image: 'image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp',
  pdf: 'application/pdf,.pdf',
  video: 'video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov',
  document: '.doc,.docx,.xls,.xlsx,.ppt,.pptx',
};

export function FileUploader({ categories, maxMb, maxVideoMb, multiple = true, disabled, onReady, onErrors, label }: {
  categories: FileCategory[]; maxMb: number; maxVideoMb?: number; multiple?: boolean; disabled?: boolean;
  onReady: (files: ReadyFile[]) => void | Promise<void>; onErrors?: (errors: string[]) => void; label?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [drag, setDrag] = useState(false);
  const [busy, setBusy] = useState(false);

  async function handle(list: FileList | null) {
    if (!list?.length) return;
    setBusy(true);
    const ready: ReadyFile[] = [];
    const errors: string[] = [];
    for (const f of Array.from(list).slice(0, 20)) {
      const check = await validateFile(f, categories, { maxMb, maxVideoMb });
      if (!check.ok) { errors.push(`${f.name}: ${check.error}`); continue; }
      let file = f;
      let ext = check.ext!;
      if (check.category === 'image') {
        file = await compressImage(f);
        if (file !== f) ext = 'jpg';
      }
      ready.push({ file, category: check.category!, ext });
    }
    if (errors.length) onErrors?.(errors);
    try { if (ready.length) await onReady(ready); } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  }

  const hint = categories.map((c) => ({ image: 'صور', pdf: 'PDF', video: `فيديو قصير (حتى ${maxVideoMb ?? maxMb} م.ب)`, document: 'Word / Excel / PowerPoint' }[c])).join('، ');
  return (
    <div
      onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
      onDragLeave={() => setDrag(false)}
      onDrop={(e) => { e.preventDefault(); setDrag(false); if (!disabled) handle(e.dataTransfer.files); }}
      className={cx('rounded-2xl border-2 border-dashed p-5 text-center transition print:hidden', drag ? 'border-brand-500 bg-brand-50' : 'border-stone-300 bg-sand-50', disabled && 'opacity-60')}>
      <UploadCloud className="mx-auto size-8 text-brand-600" aria-hidden />
      <p className="mt-2 text-sm font-semibold text-stone-700">{label ?? 'اسحبي الملفات هنا أو'}</p>
      <button type="button" disabled={disabled || busy} onClick={() => input.current?.click()}
        className="mt-2 rounded-xl bg-brand-700 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-800 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2">
        {busy ? 'جارٍ التجهيز والرفع…' : 'اختيار ملفات'}
      </button>
      <p className="mt-2 text-xs text-stone-500">المسموح: {hint} — الحد {maxMb} م.ب للملف. تُضغط الصور تلقائيًا.</p>
      <input ref={input} type="file" className="sr-only" multiple={multiple} accept={categories.map((c) => ACCEPT[c]).join(',')}
        onChange={(e) => handle(e.target.files)} aria-label="اختيار ملفات للرفع" tabIndex={-1} />
    </div>
  );
}
