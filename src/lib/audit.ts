// وصف عربي مختصر لعمليات سجل التدقيق
import type { AuditLog } from './types';
import { statusLabel } from './constants';

const TABLES: Record<string, string> = {
  programs: 'برنامج', program_assignments: 'إسناد برنامج', program_collaborators: 'معلمة متعاونة', execution_reports: 'تقرير تنفيذ',
  attachments: 'شاهد', approvals: 'اعتماد', activity_plans: 'خطة', profiles: 'مستخدمة', school_settings: 'الإعدادات',
  access_codes: 'رمز دخول', evaluation_indicators: 'مؤشر', indicator_evidence: 'شاهد مؤشر', indicator_programs: 'ربط مؤشر ببرنامج',
  folders: 'مجلد', documents: 'ملف', signatures: 'توقيع/ختم', impact_measurements: 'قياس أثر', teacher_tasks: 'مهمة',
  activity_fields: 'مجال', academic_terms: 'فصل دراسي', role_permissions: 'صلاحية دور',
};
const ACTIONS: Record<string, string> = {
  insert: 'إضافة', update: 'تعديل', delete: 'حذف', login: 'تسجيل دخول', submit_report: 'إرسال تقرير للمراجعة',
  approve_report_final: 'اعتماد نهائي لتقرير', create_user: 'إنشاء مستخدمة', import_users: 'استيراد مستخدمات', update_user: 'تعديل مستخدمة',
  reset_password: 'تغيير كلمة مرور', issue_access_code: 'إصدار رمز دخول', revoke_access_code: 'إلغاء رمز دخول', revoke_all_codes: 'إلغاء كل رموز مستخدمة',
  bootstrap_owner: 'إنشاء حساب المديرة الأول', backup_export: 'تصدير نسخة احتياطية',
};

export function auditActionLabel(a: AuditLog): string {
  const action = ACTIONS[a.action] ?? a.action;
  const table = a.table_name ? TABLES[a.table_name] ?? a.table_name : '';
  const d = a.details ?? {};
  let extra = '';
  if (typeof d.title === 'string') extra = ` «${d.title}»`;
  if (typeof d.from_status === 'string' && typeof d.status === 'string') extra += ` (${statusLabel(d.from_status)} ← ${statusLabel(d.status)})`;
  else if (Array.isArray(d.changed)) extra += ` — الحقول: ${(d.changed as string[]).slice(0, 4).join('، ')}`;
  return ['insert', 'update', 'delete'].includes(a.action) ? `${action} ${table}${extra}` : `${action}${extra}`;
}

export const AUDIT_TABLES = TABLES;
