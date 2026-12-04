// رسائل نجاح وخطأ عربية تظهر لفترة قصيرة، مع aria-live لقارئات الشاشة
import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import { CheckCircle2, AlertTriangle, Info, X } from 'lucide-react';
import { toArabicError } from '@/lib/errors';

type Kind = 'success' | 'error' | 'info';
interface ToastItem { id: number; kind: Kind; message: string }
interface ToastApi { success: (m: string) => void; error: (e: unknown) => void; info: (m: string) => void }

const Ctx = createContext<ToastApi | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const push = useCallback((kind: Kind, message: string) => {
    const id = Date.now() + Math.random();
    setItems((s) => [...s.slice(-3), { id, kind, message }]);
    setTimeout(() => setItems((s) => s.filter((t) => t.id !== id)), kind === 'error' ? 7000 : 4000);
  }, []);
  const api: ToastApi = {
    success: (m) => push('success', m),
    error: (e) => push('error', typeof e === 'string' ? e : toArabicError(e)),
    info: (m) => push('info', m),
  };
  const icon = { success: CheckCircle2, error: AlertTriangle, info: Info };
  const tone = { success: 'bg-emerald-700', error: 'bg-rose-700', info: 'bg-brand-800' };
  return (
    <Ctx.Provider value={api}>
      {children}
      <div aria-live="polite" aria-atomic="false" className="pointer-events-none fixed inset-x-0 bottom-4 z-[60] flex flex-col items-center gap-2 px-4 print:hidden">
        {items.map((t) => {
          const I = icon[t.kind];
          return (
            <div key={t.id} role={t.kind === 'error' ? 'alert' : 'status'} className={`pointer-events-auto flex w-full max-w-md items-start gap-3 rounded-2xl px-4 py-3 text-sm text-white shadow-lg ${tone[t.kind]}`}>
              <I className="mt-0.5 size-5 shrink-0" aria-hidden />
              <p className="flex-1 leading-6">{t.message}</p>
              <button type="button" aria-label="إغلاق" onClick={() => setItems((s) => s.filter((x) => x.id !== t.id))}><X className="size-4" /></button>
            </div>
          );
        })}
      </div>
    </Ctx.Provider>
  );
}

export function useToast() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useToast خارج ToastProvider');
  return c;
}
