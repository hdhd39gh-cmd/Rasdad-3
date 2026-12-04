// مكونات واجهة أساسية متوافقة مع RTL وقابلية الوصول
import { forwardRef, useId, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { Loader2, Inbox, type LucideIcon } from 'lucide-react';
import { STATUS_TONES, statusLabel, INDICATOR_LEVEL_TONES, INDICATOR_LEVEL_LABELS } from '@/lib/constants';
import type { IndicatorLevel } from '@/lib/types';

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(' ');
}

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'gold' | 'success';
const VARIANTS: Record<Variant, string> = {
  primary: 'bg-brand-700 text-white hover:bg-brand-800 focus-visible:ring-brand-500',
  secondary: 'bg-white text-brand-800 ring-1 ring-inset ring-brand-200 hover:bg-brand-50 focus-visible:ring-brand-500',
  ghost: 'text-brand-800 hover:bg-brand-50 focus-visible:ring-brand-500',
  danger: 'bg-rose-700 text-white hover:bg-rose-800 focus-visible:ring-rose-500',
  gold: 'bg-gold-500 text-white hover:bg-gold-600 focus-visible:ring-gold-400',
  success: 'bg-emerald-700 text-white hover:bg-emerald-800 focus-visible:ring-emerald-500',
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant; size?: 'sm' | 'md' | 'lg'; loading?: boolean; icon?: LucideIcon;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'primary', size = 'md', loading, icon: Icon, className, children, disabled, type = 'button', ...rest }, ref) {
  return (
    <button ref={ref} type={type} disabled={disabled || loading} aria-busy={loading || undefined}
      className={cx('inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 print:hidden',
        size === 'sm' ? 'px-3 py-1.5 text-sm' : size === 'lg' ? 'px-6 py-3 text-base' : 'px-4 py-2 text-sm', VARIANTS[variant], className)}
      {...rest}>
      {loading ? <Loader2 className="size-4 animate-spin" aria-hidden /> : Icon ? <Icon className="size-4" aria-hidden /> : null}
      {children}
    </button>
  );
});

const inputBase = 'block w-full rounded-xl border-0 bg-white px-3 py-2.5 text-stone-900 shadow-sm ring-1 ring-inset ring-stone-300 placeholder:text-stone-400 focus:ring-2 focus:ring-inset focus:ring-brand-600 disabled:bg-stone-100 aria-[invalid=true]:ring-rose-500 text-sm';

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Input({ className, ...p }, ref) {
  return <input ref={ref} className={cx(inputBase, className)} {...p} />;
});
export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(function Textarea({ className, rows = 3, ...p }, ref) {
  return <textarea ref={ref} rows={rows} className={cx(inputBase, 'leading-7', className)} {...p} />;
});
export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(function Select({ className, children, ...p }, ref) {
  return <select ref={ref} className={cx(inputBase, 'pe-8', className)} {...p}>{children}</select>;
});

/** حقل نموذج مع تسمية ورسالة خطأ مرتبطة (aria-describedby) */
export function Field({ label, error, hint, required, children, className }: {
  label: string; error?: string; hint?: string; required?: boolean; className?: string;
  children: (props: { id: string; 'aria-invalid'?: boolean; 'aria-describedby'?: string }) => ReactNode;
}) {
  const id = useId();
  const descId = error ? `${id}-err` : hint ? `${id}-hint` : undefined;
  return (
    <div className={cx('space-y-1.5', className)}>
      <label htmlFor={id} className="block text-sm font-semibold text-stone-700">
        {label}{required && <span className="text-rose-600 ms-0.5" aria-hidden>*</span>}
      </label>
      {children({ id, 'aria-invalid': error ? true : undefined, 'aria-describedby': descId })}
      {error ? <p id={descId} role="alert" className="text-xs font-medium text-rose-700">{error}</p>
        : hint ? <p id={descId} className="text-xs text-stone-500">{hint}</p> : null}
    </div>
  );
}

export function Card({ children, className, title, actions, ...rest }: { children: ReactNode; className?: string; title?: ReactNode; actions?: ReactNode } & Record<string, unknown>) {
  return (
    <section className={cx('rounded-2xl bg-white p-4 shadow-sm ring-1 ring-stone-200/80 sm:p-5 print:shadow-none print:ring-stone-300', className)} {...rest}>
      {(title || actions) && (
        <header className="mb-4 flex flex-wrap items-center justify-between gap-2">
          {title && <h2 className="text-base font-bold text-brand-900">{title}</h2>}
          {actions && <div className="flex flex-wrap gap-2 print:hidden">{actions}</div>}
        </header>
      )}
      {children}
    </section>
  );
}

export function Badge({ children, tone = 'bg-stone-100 text-stone-700 ring-stone-300', className }: { children: ReactNode; tone?: string; className?: string }) {
  return <span className={cx('inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset', tone, className)}>{children}</span>;
}

export function StatusBadge({ status, labels }: { status: string | null | undefined; labels?: Record<string, string> }) {
  const s = status ?? 'none';
  return <Badge tone={STATUS_TONES[s] ?? STATUS_TONES.draft}>{statusLabel(s, labels)}</Badge>;
}

export function LevelBadge({ level }: { level: IndicatorLevel }) {
  return <Badge tone={INDICATOR_LEVEL_TONES[level]}>{INDICATOR_LEVEL_LABELS[level]}</Badge>;
}

export function Spinner({ label = 'جارٍ التحميل…', className }: { label?: string; className?: string }) {
  return (
    <div role="status" aria-live="polite" className={cx('flex items-center justify-center gap-2 py-10 text-stone-500', className)}>
      <Loader2 className="size-5 animate-spin text-brand-600" aria-hidden /> <span className="text-sm">{label}</span>
    </div>
  );
}

export function FullPageSpinner() {
  return <div className="grid min-h-dvh place-items-center bg-sand-50"><Spinner /></div>;
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cx('animate-pulse rounded-xl bg-stone-200/70', className)} aria-hidden />;
}

export function EmptyState({ icon: Icon = Inbox, title, description, action }: { icon?: LucideIcon; title: string; description?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-stone-300 bg-white/60 px-6 py-12 text-center">
      <div className="grid size-14 place-items-center rounded-2xl bg-brand-50 text-brand-700"><Icon className="size-7" aria-hidden /></div>
      <h3 className="text-base font-bold text-stone-800">{title}</h3>
      {description && <p className="max-w-md text-sm text-stone-500">{description}</p>}
      {action}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-center gap-3 rounded-2xl bg-rose-50 px-6 py-8 text-center ring-1 ring-rose-200">
      <p className="text-sm font-semibold text-rose-800">{message}</p>
      {onRetry && <Button variant="secondary" size="sm" onClick={onRetry}>إعادة المحاولة</Button>}
    </div>
  );
}

export function PageHeader({ title, description, actions, icon: Icon }: { title: string; description?: string; actions?: ReactNode; icon?: LucideIcon }) {
  return (
    <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
      <div className="flex items-start gap-3">
        {Icon && <div className="grid size-11 shrink-0 place-items-center rounded-2xl bg-brand-700 text-white shadow-sm print:hidden"><Icon className="size-5" aria-hidden /></div>}
        <div>
          <h1 className="text-xl font-extrabold text-brand-900 sm:text-2xl">{title}</h1>
          {description && <p className="mt-1 text-sm text-stone-600">{description}</p>}
        </div>
      </div>
      {actions && <div className="flex flex-wrap gap-2 print:hidden">{actions}</div>}
    </div>
  );
}

export function StatCard({ label, value, icon: Icon, tone = 'brand', hint }: { label: string; value: ReactNode; icon?: LucideIcon; tone?: 'brand' | 'gold' | 'wine' | 'emerald' | 'amber' | 'rose' | 'sky'; hint?: string }) {
  const tones: Record<string, string> = {
    brand: 'bg-brand-50 text-brand-700', gold: 'bg-gold-50 text-gold-700', wine: 'bg-wine-50 text-wine-700',
    emerald: 'bg-emerald-50 text-emerald-700', amber: 'bg-amber-50 text-amber-700', rose: 'bg-rose-50 text-rose-700', sky: 'bg-sky-50 text-sky-700',
  };
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-stone-200/80">
      {Icon && <div className={cx('grid size-11 shrink-0 place-items-center rounded-xl', tones[tone])}><Icon className="size-5" aria-hidden /></div>}
      <div className="min-w-0">
        <p className="truncate text-xs font-semibold text-stone-500">{label}</p>
        <p className="text-2xl font-extrabold tabular-nums text-stone-900">{value}</p>
        {hint && <p className="text-[11px] text-stone-400">{hint}</p>}
      </div>
    </div>
  );
}

export function ProgressBar({ value, label, className }: { value: number; label?: string; className?: string }) {
  const v = Math.max(0, Math.min(100, Math.round(value)));
  const color = v >= 85 ? 'bg-emerald-600' : v >= 50 ? 'bg-brand-600' : v >= 25 ? 'bg-amber-500' : 'bg-stone-400';
  return (
    <div className={cx('flex items-center gap-2', className)}>
      <div className="h-2 flex-1 overflow-hidden rounded-full bg-stone-200" role="progressbar" aria-valuenow={v} aria-valuemin={0} aria-valuemax={100} aria-label={label ?? 'نسبة الإنجاز'}>
        <div className={cx('h-full rounded-full transition-all', color)} style={{ width: `${v}%` }} />
      </div>
      <span className="w-10 text-end text-xs font-bold tabular-nums text-stone-600">{v}%</span>
    </div>
  );
}

export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: { key: T; label: string; count?: number }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div role="tablist" className="mb-4 flex gap-1 overflow-x-auto rounded-xl bg-stone-100 p-1 print:hidden">
      {tabs.map((t) => (
        <button key={t.key} role="tab" type="button" aria-selected={value === t.key} onClick={() => onChange(t.key)}
          className={cx('whitespace-nowrap rounded-lg px-3 py-2 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500',
            value === t.key ? 'bg-white text-brand-800 shadow-sm' : 'text-stone-600 hover:text-brand-800')}>
          {t.label}{t.count != null && <span className="ms-1.5 rounded-full bg-stone-200 px-1.5 text-[11px] tabular-nums">{t.count}</span>}
        </button>
      ))}
    </div>
  );
}

export function KeyValue({ items, cols = 2 }: { items: { label: string; value: ReactNode }[]; cols?: 1 | 2 | 3 }) {
  return (
    <dl className={cx('grid gap-x-6 gap-y-3', cols === 3 ? 'sm:grid-cols-3' : cols === 2 ? 'sm:grid-cols-2' : '')}>
      {items.map((i) => (
        <div key={i.label} className="min-w-0">
          <dt className="text-xs font-semibold text-stone-500">{i.label}</dt>
          <dd className="mt-0.5 whitespace-pre-line break-words text-sm text-stone-900">{i.value ?? '—'}</dd>
        </div>
      ))}
    </dl>
  );
}
