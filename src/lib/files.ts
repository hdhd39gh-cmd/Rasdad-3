// التحقق من الملفات قبل الرفع: الامتداد + MIME + التوقيع الثنائي (magic bytes) + الحجم، وضغط الصور.

export type FileCategory = 'image' | 'pdf' | 'video' | 'document';

interface Rule { exts: string[]; mimes: string[]; category: FileCategory }

export const FILE_RULES: Rule[] = [
  { category: 'image', exts: ['jpg', 'jpeg'], mimes: ['image/jpeg'] },
  { category: 'image', exts: ['png'], mimes: ['image/png'] },
  { category: 'image', exts: ['webp'], mimes: ['image/webp'] },
  { category: 'pdf', exts: ['pdf'], mimes: ['application/pdf'] },
  { category: 'video', exts: ['mp4', 'm4v'], mimes: ['video/mp4'] },
  { category: 'video', exts: ['webm'], mimes: ['video/webm'] },
  { category: 'video', exts: ['mov'], mimes: ['video/quicktime'] },
  { category: 'document', exts: ['doc'], mimes: ['application/msword'] },
  { category: 'document', exts: ['docx'], mimes: ['application/vnd.openxmlformats-officedocument.wordprocessingml.document'] },
  { category: 'document', exts: ['xls'], mimes: ['application/vnd.ms-excel'] },
  { category: 'document', exts: ['xlsx'], mimes: ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'] },
  { category: 'document', exts: ['ppt'], mimes: ['application/vnd.ms-powerpoint'] },
  { category: 'document', exts: ['pptx'], mimes: ['application/vnd.openxmlformats-officedocument.presentationml.presentation'] },
];

export const EVIDENCE_CATEGORIES: FileCategory[] = ['image', 'pdf', 'video'];
export const LIBRARY_CATEGORIES: FileCategory[] = ['image', 'pdf', 'document'];
export const SIGNATURE_CATEGORIES: FileCategory[] = ['image'];

export function extensionOf(name: string): string {
  const m = /\.([A-Za-z0-9]{1,5})$/.exec(name.trim());
  return m ? m[1].toLowerCase() : '';
}

export interface FileCheck { ok: boolean; error?: string; category?: FileCategory; mime?: string; ext?: string }

/** فحص الامتداد وMIME والحجم (متزامن) */
export function checkFileMeta(file: { name: string; type: string; size: number }, allowed: FileCategory[], limits: { maxMb: number; maxVideoMb?: number }): FileCheck {
  const ext = extensionOf(file.name);
  const rule = FILE_RULES.find((r) => r.exts.includes(ext) && allowed.includes(r.category));
  if (!rule) return { ok: false, error: `نوع الملف «${ext || 'غير معروف'}» غير مسموح` };
  // بعض الأجهزة ترسل MIME فارغًا؛ نعتمد عندها على التوقيع الثنائي
  if (file.type && !rule.mimes.includes(file.type)) return { ok: false, error: 'نوع الملف لا يطابق امتداده' };
  const maxMb = rule.category === 'video' ? limits.maxVideoMb ?? limits.maxMb : limits.maxMb;
  if (file.size <= 0) return { ok: false, error: 'الملف فارغ' };
  if (file.size > maxMb * 1024 * 1024) return { ok: false, error: `حجم الملف يتجاوز الحد المسموح (${maxMb} ميجابايت)` };
  return { ok: true, category: rule.category, mime: rule.mimes[0], ext };
}

/** فحص التوقيع الثنائي لأول البايتات للتأكد أن المحتوى يطابق النوع */
export function sniffMatches(bytes: Uint8Array, ext: string): boolean {
  const b = (i: number) => bytes[i];
  const ascii = (start: number, s: string) => [...s].every((ch, i) => bytes[start + i] === ch.charCodeAt(0));
  switch (ext) {
    case 'jpg': case 'jpeg': return b(0) === 0xff && b(1) === 0xd8 && b(2) === 0xff;
    case 'png': return b(0) === 0x89 && ascii(1, 'PNG');
    case 'webp': return ascii(0, 'RIFF') && ascii(8, 'WEBP');
    case 'pdf': return ascii(0, '%PDF');
    case 'mp4': case 'm4v': case 'mov': return ascii(4, 'ftyp') || ascii(4, 'moov') || ascii(4, 'wide') || ascii(4, 'mdat');
    case 'webm': return b(0) === 0x1a && b(1) === 0x45 && b(2) === 0xdf && b(3) === 0xa3;
    case 'docx': case 'xlsx': case 'pptx': return b(0) === 0x50 && b(1) === 0x4b; // ZIP
    case 'doc': case 'xls': case 'ppt': return b(0) === 0xd0 && b(1) === 0xcf && b(2) === 0x11 && b(3) === 0xe0;
    default: return false;
  }
}

/** قراءة أول البايتات (مع بديل FileReader للمتصفحات القديمة) */
async function readHead(file: Blob, n: number): Promise<Uint8Array> {
  const part = file.slice(0, n);
  if (typeof part.arrayBuffer === 'function') return new Uint8Array(await part.arrayBuffer());
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(new Uint8Array(r.result as ArrayBuffer));
    r.onerror = () => reject(r.error);
    r.readAsArrayBuffer(part);
  });
}

/** التحقق الكامل (غير متزامن): البيانات الوصفية ثم التوقيع الثنائي */
export async function validateFile(file: File, allowed: FileCategory[], limits: { maxMb: number; maxVideoMb?: number }): Promise<FileCheck> {
  const meta = checkFileMeta(file, allowed, limits);
  if (!meta.ok) return meta;
  const head = await readHead(file, 16);
  if (!sniffMatches(head, meta.ext!)) return { ok: false, error: 'محتوى الملف لا يطابق نوعه أو الملف تالف' };
  return meta;
}

/** اسم عشوائي آمن للتخزين (لا نستخدم اسم الملف الأصلي في المسار) */
export function randomFileName(ext: string): string {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  return [...bytes].map((x) => x.toString(16).padStart(2, '0')).join('') + '.' + ext.toLowerCase();
}

/** ضغط الصورة قبل الرفع: تصغير لأقصى بُعد وتحويل لـ JPEG/WebP بجودة مناسبة */
export async function compressImage(file: File, maxDim = 1600, quality = 0.82): Promise<File> {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type) || typeof createImageBitmap !== 'function') return file;
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, maxDim / Math.max(bmp.width, bmp.height));
    if (scale === 1 && file.size < 600 * 1024) return file;
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;
    ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    bmp.close?.();
    const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/jpeg', quality));
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' });
  } catch {
    return file;
  }
}

export function formatBytes(n: number | null | undefined): string {
  if (!n) return '—';
  if (n < 1024) return `${n} بايت`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} ك.ب`;
  return `${(n / 1024 / 1024).toFixed(1)} م.ب`;
}

/** تنظيف الاسم المعروض للملف (للعرض فقط، لا يدخل في المسار) */
export function safeDisplayName(name: string): string {
  return name.replace(/[<>:"/\\|?*\u0000-\u001f]/g, '').slice(0, 120) || 'ملف';
}
