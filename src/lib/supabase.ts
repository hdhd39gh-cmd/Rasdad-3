import { createClient } from '@supabase/supabase-js';
import { env } from './env';

// عميل المتصفح يستخدم مفتاح anon فقط؛ كل الصلاحيات تُفرض عبر RLS في قاعدة البيانات.
export const supabase = createClient(env.supabaseUrl || 'http://localhost:54321', env.supabaseAnonKey || 'missing-anon-key', {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: 'sap-auth' },
  global: { headers: { 'x-client-info': 'school-activity-platform/1.0' } },
});
