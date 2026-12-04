// نافذة استيراد Excel عامة: اختيار الملف، معاينة الصفوف الصالحة والأخطاء، ثم التأكيد
import { useState, type ReactNode } from 'react';
import { FileSpreadsheet, Download } from 'lucide-react';
import { readExcel } from '@/lib/excel';
import type { ImportResult } from '@/lib/importers';
import { Button } from './ui/ui';
import { Modal } from './ui/Modal';
import { useToast } from './ui/Toast';

export function ImportModal<T>({ open, onClose, title, headerMap, map, onImport, templateHref, preview }: {
  open: boolean; onClose: () => void; title: string; headerMap: Record<string, string>;
  map: (rows: Record<string, string>[]) => ImportResult<T>; onImport: (rows: T[]) => Promise<void>;
  templateHref: string; preview: (row: T) => ReactNode;
}) {
  const toast = useToast();
  const [res, setRes] = useState<ImportResult<T> | null>(null);
  const [busy, setBusy] = useState(false);
  const close = () => { setRes(null); onClose(); };
  async function onFile(f: File | undefined) {
    if (!f) return;
    if (!/\.xlsx$/i.test(f.name)) { toast.error('اختاري ملف Excel بصيغة xlsx'); return; }
    try { setRes(map(await readExcel(f, headerMap))); } catch (e) { toast.error(e); }
  }
  return (
    <Modal open={open} onClose={close} title={title} size="lg" footer={<>
      <Button variant="secondary" onClick={close}>إلغاء</Button>
      <Button disabled={!res?.valid.length} loading={busy} onClick={async () => { setBusy(true); try { await onImport(res!.valid); close(); } catch (e) { toast.error(e); } finally { setBusy(false); } }}>
        استيراد {res?.valid.length ?? 0} سجل
      </Button>
    </>}>
      <div className="space-y-4">
        <a href={templateHref} download className="inline-flex items-center gap-2 text-sm font-semibold text-brand-700 hover:underline"><Download className="size-4" /> تنزيل قالب الاستيراد</a>
        <label className="flex cursor-pointer flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-stone-300 bg-sand-50 p-6 text-center hover:border-brand-500">
          <FileSpreadsheet className="size-8 text-emerald-700" />
          <span className="text-sm font-semibold">اختاري ملف Excel (xlsx)</span>
          <input type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="sr-only" onChange={(e) => onFile(e.target.files?.[0])} />
        </label>
        {res && (
          <>
            <p className="text-sm"><b className="text-emerald-700">{res.valid.length}</b> صف صالح — <b className="text-rose-700">{res.errors.length}</b> صف به أخطاء</p>
            {res.errors.length > 0 && (
              <ul className="max-h-32 overflow-y-auto rounded-xl bg-rose-50 p-3 text-xs text-rose-800">
                {res.errors.map((e) => <li key={e.row}>الصف {e.row}: {e.message}</li>)}
              </ul>
            )}
            <ul className="max-h-60 divide-y divide-stone-100 overflow-y-auto rounded-xl ring-1 ring-stone-200 text-sm">
              {res.valid.slice(0, 50).map((r, i) => <li key={i} className="px-3 py-2">{preview(r)}</li>)}
            </ul>
          </>
        )}
      </div>
    </Modal>
  );
}
