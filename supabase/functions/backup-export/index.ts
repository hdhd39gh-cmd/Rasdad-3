// تصدير نسخة احتياطية JSON لبيانات المنصة (للمديرة). لا يتضمن تجزئات الرموز ولا سجلات محاولات الدخول.
// النسخة الكاملة لقاعدة البيانات تتم عبر pg_dump أو نسخ Supabase اليومية (انظري README).
import { handler, json, HttpError } from '../_shared/http.ts';
import { adminClient, getCaller, requirePerm, rateLimit, audit } from '../_shared/supabase.ts';

const TABLES = [
  'school_settings', 'academic_terms', 'roles', 'permissions', 'role_permissions', 'profiles', 'activity_fields',
  'activity_plans', 'programs', 'program_assignments', 'program_collaborators', 'teacher_tasks', 'execution_reports',
  'report_versions', 'report_reviews', 'approvals', 'attachments', 'signatures', 'impact_measurements', 'impact_questions',
  'impact_responses', 'evaluation_indicators', 'indicator_programs', 'indicator_evidence', 'folders', 'documents', 'notifications',
];

Deno.serve(handler(async (req) => {
  if (req.method !== 'POST') throw new HttpError(405, 'طريقة غير مدعومة');
  const caller = await getCaller(req);
  requirePerm(caller, 'backup.export');
  await rateLimit('backup:' + caller.id, 5, 3600);
  const db = adminClient();
  const out: Record<string, unknown[]> = {};
  for (const t of TABLES) {
    const rows: unknown[] = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await db.from(t).select('*').range(from, from + 999);
      if (error) throw error;
      rows.push(...(data ?? []));
      if (!data || data.length < 1000) break;
    }
    out[t] = rows;
  }
  const { data: codes } = await db.from('access_codes').select('id, profile_id, code_hint, expires_at, status, created_at');
  out['access_codes_meta'] = codes ?? [];
  await audit(caller.id, 'backup_export', null, null, { tables: TABLES.length });
  return json(req, { exported_at: new Date().toISOString(), format: 'school-activity-platform/v1', tables: out });
}));
