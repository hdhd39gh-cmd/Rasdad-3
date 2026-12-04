// قراءة متغيرات البيئة العامة والتحقق منها مبكرًا برسالة واضحة
export const env = {
  supabaseUrl: import.meta.env.VITE_SUPABASE_URL ?? '',
  supabaseAnonKey: import.meta.env.VITE_SUPABASE_ANON_KEY ?? '',
  appName: import.meta.env.VITE_APP_NAME || 'منصة إدارة النشاط المدرسي',
};

export const envReady = /^https:\/\/|^http:\/\/(localhost|127\.0\.0\.1)/.test(env.supabaseUrl) && env.supabaseAnonKey.length > 20;
