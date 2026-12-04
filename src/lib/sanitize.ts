// حماية من XSS: React يهرب النصوص تلقائيًا؛ هذه الأدوات للروابط والنصوص الحرة.
import DOMPurify from 'dompurify';

/** قبول روابط https فقط (يمنع javascript: و data:) */
export function safeUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const u = new URL(url.trim());
    return u.protocol === 'https:' ? u.toString() : null;
  } catch {
    return null;
  }
}

/** إزالة أي وسوم HTML من نص حر قبل الحفظ */
export function plainText(input: string | null | undefined): string {
  if (!input) return '';
  return DOMPurify.sanitize(input, { ALLOWED_TAGS: [], ALLOWED_ATTR: [] }).trim();
}

/** مسار داخلي آمن للتنقل من رابط تنبيه */
export function safeInternalPath(path: string | null | undefined): string | null {
  if (!path || !/^\/[A-Za-z0-9/_\-?=&.]*$/.test(path) || path.startsWith('//')) return null;
  return path;
}
