// تحميل كسول للصفحات مع إعادة المحاولة عند انقطاع الشبكة (ينتظر عودة الاتصال ثم يعيد التحميل)
import { lazy, type ComponentType } from 'react';

function waitOnline(): Promise<void> {
  if (navigator.onLine) return new Promise((r) => setTimeout(r, 800));
  return new Promise((r) => window.addEventListener('online', () => r(), { once: true }));
}

export function lazyWithRetry<T extends ComponentType<object>>(factory: () => Promise<{ default: T }>, retries = 4) {
  return lazy(async () => {
    for (let attempt = 0; ; attempt++) {
      try {
        const mod = await factory();
        try { sessionStorage.removeItem('sap-chunk-reload'); } catch { /* ignore */ }
        return mod;
      } catch (e) {
        if (attempt >= retries) {
          // بعض المتصفحات تحفظ فشل تحميل الوحدة؛ نعيد تحميل الصفحة مرة واحدة فقط
          try {
            if (navigator.onLine && !sessionStorage.getItem('sap-chunk-reload')) {
              sessionStorage.setItem('sap-chunk-reload', '1');
              window.location.reload();
              return new Promise<never>(() => undefined);
            }
          } catch { /* التخزين غير متاح */ }
          throw e;
        }
        await waitOnline();
      }
    }
  });
}
