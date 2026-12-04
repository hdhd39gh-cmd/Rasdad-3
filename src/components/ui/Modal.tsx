// نافذة حوار قابلة للوصول: حصر التركيز، الإغلاق بـ Esc، إعادة التركيز للعنصر السابق
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { Button, Textarea, cx } from './ui';

export function Modal({ open, onClose, title, children, footer, size = 'md' }: {
  open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode; size?: 'sm' | 'md' | 'lg' | 'xl';
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const el = ref.current;
    const focusables = () => Array.from(el?.querySelectorAll<HTMLElement>('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])') ?? []).filter((x) => !x.hasAttribute('disabled'));
    setTimeout(() => (focusables()[1] ?? focusables()[0])?.focus(), 30);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); onClose(); }
      if (e.key === 'Tab') {
        const f = focusables();
        if (!f.length) return;
        if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
      }
    };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = ''; prev?.focus?.(); };
  }, [open, onClose]);
  if (!open) return null;
  const widths = { sm: 'max-w-md', md: 'max-w-xl', lg: 'max-w-3xl', xl: 'max-w-5xl' };
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-stone-900/50 p-0 backdrop-blur-[2px] sm:items-center sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={ref} role="dialog" aria-modal="true" aria-labelledby="modal-title" dir="rtl"
        className={cx('flex max-h-[94dvh] w-full flex-col rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl', widths[size])}>
        <div className="flex items-center justify-between gap-3 border-b border-stone-200 px-5 py-4">
          <h2 id="modal-title" className="text-lg font-bold text-brand-900">{title}</h2>
          <button type="button" onClick={onClose} aria-label="إغلاق" className="rounded-lg p-1.5 text-stone-500 hover:bg-stone-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"><X className="size-5" /></button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-stone-200 px-5 py-3">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

/** تأكيد إجراء، مع حقل سبب اختياري/إلزامي */
export function ConfirmDialog({ open, onClose, onConfirm, title, message, confirmLabel = 'تأكيد', danger, reason, reasonLabel = 'السبب', loading }: {
  open: boolean; onClose: () => void; onConfirm: (reason: string) => void; title: string; message?: ReactNode; confirmLabel?: string;
  danger?: boolean; reason?: 'required' | 'optional'; reasonLabel?: string; loading?: boolean;
}) {
  const [text, setText] = useState('');
  useEffect(() => { if (open) setText(''); }, [open]);
  const invalid = reason === 'required' && text.trim().length < 5;
  return (
    <Modal open={open} onClose={onClose} title={title} size="sm" footer={<>
      <Button variant="secondary" onClick={onClose}>إلغاء</Button>
      <Button variant={danger ? 'danger' : 'primary'} loading={loading} disabled={invalid} onClick={() => onConfirm(text.trim())}>{confirmLabel}</Button>
    </>}>
      {message && <div className="mb-3 text-sm leading-7 text-stone-700">{message}</div>}
      {reason && (
        <label className="block space-y-1.5">
          <span className="text-sm font-semibold text-stone-700">{reasonLabel}{reason === 'required' && <span className="text-rose-600"> *</span>}</span>
          <Textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={2000} rows={4} />
          {reason === 'required' && <span className="text-xs text-stone-500">5 أحرف على الأقل</span>}
        </label>
      )}
    </Modal>
  );
}
