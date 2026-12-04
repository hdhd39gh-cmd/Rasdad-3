// تحويل الأخطاء (Supabase / PostgREST / الشبكة / Edge Functions) لرسائل عربية مفهومة

export class AppError extends Error {
  constructor(message: string, public code?: string, public status?: number) {
    super(message);
  }
}

const PG_CODES: Record<string, string> = {
  '42501': 'لا تملكين صلاحية تنفيذ هذه العملية',
  '23505': 'البيانات مكررة (القيمة مستخدمة مسبقًا)',
  '23503': 'لا يمكن الحذف لارتباط السجل ببيانات أخرى؛ استخدمي الأرشفة',
  '23514': 'قيمة غير صالحة في أحد الحقول',
  '22P02': 'صيغة بيانات غير صحيحة',
  '22001': 'النص أطول من المسموح',
  PGRST116: 'السجل غير موجود أو لا تملكين صلاحية عرضه',
  PGRST301: 'انتهت الجلسة، سجلي الدخول مجددًا',
};

export function isNetworkError(e: unknown): boolean {
  const msg = String((e as Error)?.message ?? e);
  return (typeof navigator !== 'undefined' && navigator.onLine === false) || /Failed to fetch|NetworkError|Load failed|network|ERR_INTERNET/i.test(msg);
}

/** رسالة عربية آمنة لأي خطأ (لا تعرض تفاصيل تقنية حساسة) */
export function toArabicError(e: unknown): string {
  if (!e) return 'حدث خطأ غير معروف';
  if (isNetworkError(e)) return 'تعذر الاتصال بالخادم. تحققي من الإنترنت ثم أعيدي المحاولة';
  const err = e as { code?: string; message?: string; status?: number };
  if (e instanceof AppError) return e.message;
  // رسائل دوال قاعدة البيانات مكتوبة بالعربية — نعرضها كما هي
  if (err.message && /[؀-ۿ]/.test(err.message)) return err.message.slice(0, 300);
  if (err.code && PG_CODES[err.code]) return PG_CODES[err.code];
  if (err.status === 401 || /JWT|token/i.test(err.message ?? '')) return 'انتهت الجلسة، سجلي الدخول مجددًا';
  if (err.status === 403) return 'لا تملكين صلاحية تنفيذ هذه العملية';
  if (err.status === 413 || /Payload too large|exceeded the maximum/i.test(err.message ?? '')) return 'حجم الملف أكبر من المسموح';
  if (/row-level security/i.test(err.message ?? '')) return PG_CODES['42501'];
  if (/mime type/i.test(err.message ?? '')) return 'نوع الملف غير مسموح';
  return 'تعذر إكمال العملية، حاولي مرة أخرى';
}

/** تسجيل مختصر للتشخيص دون بيانات شخصية أو رموز */
export function logError(context: string, e: unknown) {
  const err = e as { code?: string; message?: string };
  console.warn(`[${context}]`, err?.code ?? '', String(err?.message ?? e).slice(0, 160));
}

/** يرمي خطأ Supabase إن وجد ويعيد البيانات */
export function unwrap<T>(res: { data: T; error: unknown }): T {
  if (res.error) throw res.error;
  return res.data;
}
