// منطق نقي (بدون اعتماديات) لرموز الدخول والتجزئة والقفل — يُختبر في Vitest ويعمل في خادم Node.

/** أبجدية بلا محارف ملتبسة (0/O، 1/I/L) لسهولة الإملاء من الجوال */
export const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const CODE_LENGTH = 8;

/** توليد رمز تفعيل عشوائي آمن تشفيريًا بصيغة XXXX-XXXX (≈ 40 بت، مع قفل بعد المحاولات الفاشلة) */
export function generateAccessCode(length = CODE_LENGTH): string {
  const out: string[] = [];
  const max = 256 - (256 % CODE_ALPHABET.length); // تجنب انحياز الباقي
  while (out.length < length) {
    const buf = new Uint8Array(length * 2);
    crypto.getRandomValues(buf);
    for (const b of buf) {
      if (b < max && out.length < length) out.push(CODE_ALPHABET[b % CODE_ALPHABET.length]);
    }
  }
  return out.join('').replace(/(.{4})(?=.)/g, '$1-');
}

/** توحيد صيغة الرمز المدخل: إزالة الفواصل والمسافات وتحويله لأحرف كبيرة */
export function normalizeCode(input: string): string {
  return input.toUpperCase().replace(/[\s\-_]/g, '');
}

export function isValidCodeFormat(input: string): boolean {
  const n = normalizeCode(input);
  return n.length === CODE_LENGTH && [...n].every((ch) => CODE_ALPHABET.includes(ch));
}

/** SHA-256 مع ملح سري (pepper) من متغيرات البيئة — لا يُخزن الرمز الأصلي إطلاقًا */
export async function hashSecret(value: string, pepper: string): Promise<string> {
  if (!pepper || pepper.length < 16) throw new Error('ACCESS_CODE_PEPPER غير مضبوط أو قصير');
  const data = new TextEncoder().encode(`${pepper}:${value}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** مقارنة بزمن ثابت لمنع هجمات التوقيت */
export function timingSafeEqual(a: string, b: string): boolean {
  const ea = new TextEncoder().encode(a);
  const eb = new TextEncoder().encode(b);
  let diff = ea.length ^ eb.length;
  const len = Math.max(ea.length, eb.length);
  for (let i = 0; i < len; i++) diff |= (ea[i] ?? 0) ^ (eb[i] ?? 0);
  return diff === 0;
}

/** حساب مدة القفل التدريجي (مطابق لدالة login_lock_status في قاعدة البيانات) */
export function lockoutMinutes(failures: number, maxAttempts: number, baseMinutes: number): number {
  if (failures < maxAttempts) return 0;
  const tier = Math.floor((failures - maxAttempts) / maxAttempts);
  return Math.min(baseMinutes * 2 ** tier, 1440);
}

/** آخر محرفين فقط للتعرف على الرمز في القوائم */
export function codeHint(code: string): string {
  return '…' + normalizeCode(code).slice(-2);
}

/** رقم الهوية الوطنية/الإقامة: 10 أرقام يبدأ بـ 1 أو 2 */
export function normalizeNationalId(input: string): string {
  return String(input ?? '').replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/\D/g, '');
}
export function isValidNationalId(input: string): boolean {
  return /^[12][0-9]{9}$/.test(normalizeNationalId(input));
}
