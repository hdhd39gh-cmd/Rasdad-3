// تنسيق التواريخ الميلادية والهجرية (أم القرى) عبر Intl دون مكتبات إضافية

export function parseDate(value: string | Date | null | undefined): Date | null {
  if (!value) return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  // تواريخ YYYY-MM-DD تُعامل كتاريخ محلي لتجنب انزياح المنطقة الزمنية
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  const d = m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function formatGregorian(value: string | Date | null | undefined, withTime = false): string {
  const d = parseDate(value);
  if (!d) return '—';
  return new Intl.DateTimeFormat('ar-SA-u-ca-gregory-nu-latn', {
    year: 'numeric', month: 'long', day: 'numeric', ...(withTime ? { hour: '2-digit', minute: '2-digit' } : {}),
  }).format(d);
}

export function formatHijri(value: string | Date | null | undefined): string {
  const d = parseDate(value);
  if (!d) return '—';
  return new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura-nu-latn', { year: 'numeric', month: 'long', day: 'numeric' }).format(d);
}

export function formatBoth(value: string | Date | null | undefined): string {
  const d = parseDate(value);
  if (!d) return '—';
  return `${formatGregorian(d)} — ${formatHijri(d)}`;
}

export function formatDateTime(value: string | null | undefined): string {
  return formatGregorian(value, true);
}

export function weekdayName(value: string | Date): string {
  const d = parseDate(value);
  return d ? new Intl.DateTimeFormat('ar-SA-u-nu-latn', { weekday: 'long' }).format(d) : '';
}

export function toISODate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function todayISO(): string {
  return toISODate(new Date());
}

export function daysUntil(value: string | null | undefined): number | null {
  const d = parseDate(value);
  if (!d) return null;
  const t = new Date();
  t.setHours(0, 0, 0, 0);
  return Math.round((d.getTime() - t.getTime()) / 86_400_000);
}

export function monthLabel(ym: string): string {
  const [y, m] = ym.split('-').map(Number);
  return new Intl.DateTimeFormat('ar-SA-u-ca-gregory-nu-latn', { month: 'short', year: 'numeric' }).format(new Date(y, m - 1, 1));
}
