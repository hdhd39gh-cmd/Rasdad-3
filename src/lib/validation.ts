// مخططات Zod للتحقق في الواجهة (مطابقة لقيود قاعدة البيانات والخادم)
import { z } from 'zod';

const optText = (max: number) => z.string().trim().max(max, `الحد الأقصى ${max} حرف`).optional().or(z.literal(''));
const httpsUrl = z.string().trim().max(1000).refine((v) => v === '' || /^https:\/\/[^\s<>"]+$/i.test(v), 'الرابط يجب أن يبدأ بـ https://');
const optInt = (min: number, max: number) =>
  z.union([z.literal(''), z.coerce.number().int('عدد صحيح فقط').min(min, `أقل قيمة ${min}`).max(max, `أعلى قيمة ${max}`)]).optional();
const optNum = (min: number, max: number) =>
  z.union([z.literal(''), z.coerce.number().min(min, `أقل قيمة ${min}`).max(max, `أعلى قيمة ${max}`)]).optional();
const optDate = z.string().regex(/^(\d{4}-\d{2}-\d{2})?$/, 'تاريخ غير صحيح').optional();

export const programSchema = z.object({
  title: z.string().trim().min(3, 'اسم البرنامج مطلوب (3 أحرف على الأقل)').max(200),
  program_type: z.enum(['program', 'initiative', 'occasion', 'competition', 'campaign', 'workshop', 'visit', 'volunteering', 'other']),
  field_id: z.string().optional(),
  plan_id: z.string().optional(),
  term_id: z.string().optional(),
  description: optText(4000),
  general_goal: optText(2000),
  detailed_goals: optText(4000),
  target_group: optText(300),
  stage: optText(60),
  grades: z.array(z.string()).default([]),
  expected_beneficiaries: optInt(0, 100000),
  start_date: optDate,
  end_date: optDate,
  hijri_label: optText(60),
  start_time: z.string().regex(/^(\d{2}:\d{2}(:\d{2})?)?$/, 'وقت غير صحيح').optional(),
  location: optText(200),
  duration_label: optText(60),
  resources: optText(2000),
  budget: optNum(0, 10_000_000),
  success_indicator: optText(1000),
  impact_tool: z.string().optional(),
  reference_url: httpsUrl.optional(),
  occasion: z.string().optional(),
  is_public: z.boolean().default(false),
  priority: z.enum(['low', 'medium', 'high']).default('medium'),
}).refine((v) => !v.start_date || !v.end_date || v.end_date >= v.start_date, { message: 'تاريخ النهاية قبل البداية', path: ['end_date'] });
export type ProgramForm = z.input<typeof programSchema>;

export const planSchema = z.object({
  title: z.string().trim().min(3, 'اسم الخطة مطلوب').max(200),
  plan_type: z.enum(['annual', 'term']),
  term_id: z.string().optional(),
  year_label: optText(20),
  vision: optText(2000), mission: optText(2000), general_goal: optText(2000),
  detailed_goals: optText(4000), field_id: z.string().optional(), target_group: optText(300),
  need_addressed: optText(2000), success_indicators: optText(4000), responsible_ids: z.array(z.string()).default([]),
  resources: optText(2000), budget: optNum(0, 10_000_000), start_date: optDate, end_date: optDate,
}).refine((v) => !v.start_date || !v.end_date || v.end_date >= v.start_date, { message: 'تاريخ النهاية قبل البداية', path: ['end_date'] });
export type PlanForm = z.input<typeof planSchema>;

/** نموذج التقرير: الحفظ كمسودة يقبل الحقول الناقصة؛ الإرسال يتطلب الأساسية */
export const reportDraftSchema = z.object({
  executed_on: optDate,
  executed_time: z.string().regex(/^(\d{2}:\d{2}(:\d{2})?)?$/, 'وقت غير صحيح').optional(),
  location: optText(200), executors: optText(500), collaborators_text: optText(1000), target_group: optText(300),
  actual_beneficiaries: optInt(0, 100000), objectives: optText(4000), steps: optText(6000), activities: optText(4000),
  resources_used: optText(2000), results: optText(4000), strengths: optText(2000), challenges: optText(2000),
  solutions: optText(2000), recommendations: optText(2000), goals_achievement_pct: optInt(0, 100),
  impact_tool: z.string().optional(), pre_score: optNum(0, 100), post_score: optNum(0, 100),
  satisfaction: optInt(1, 5), declaration: z.boolean().default(false),
});
export type ReportForm = z.input<typeof reportDraftSchema>;

export const reportSubmitSchema = reportDraftSchema.extend({
  executed_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'تاريخ التنفيذ مطلوب'),
  steps: z.string().trim().min(10, 'صفي خطوات التنفيذ (10 أحرف على الأقل)').max(6000),
  results: z.string().trim().min(5, 'اكتبي النتائج المحققة').max(4000),
  actual_beneficiaries: z.coerce.number({ error: 'عدد المستفيدات مطلوب' }).int().min(0).max(100000),
  declaration: z.literal(true, { error: 'يجب الإقرار بصحة البيانات' }),
});

export const indicatorSchema = z.object({
  number: z.string().trim().min(1, 'رقم المؤشر مطلوب').max(20),
  standard: optText(200),
  domain: z.string().trim().min(2, 'المجال مطلوب').max(120),
  text: z.string().trim().min(3, 'نص المؤشر مطلوب').max(1000),
  requirement: optText(2000),
  level: z.enum(['not_started', 'in_progress', 'completed', 'needs_improvement']),
  progress: z.coerce.number().int().min(0).max(100),
  responsible_id: z.string().optional(),
  due_date: optDate,
  notes: optText(2000),
});
export type IndicatorForm = z.input<typeof indicatorSchema>;

/** رقم الهوية/الإقامة: يقبل الأرقام العربية ويحولها، 10 أرقام يبدأ بـ 1 أو 2 */
export function normalizeNationalId(v: string): string {
  return String(v ?? '').replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/\D/g, '');
}
export const nationalIdField = z.string().transform(normalizeNationalId).pipe(z.string().regex(/^[12][0-9]{9}$/, 'رقم الهوية 10 أرقام ويبدأ بـ 1 أو 2'));
const passwordField = z.string().min(8, 'كلمة المرور 8 أحرف على الأقل').max(128)
  .regex(/[A-Za-z\u0600-\u06FF]/, 'يجب أن تحتوي حرفًا').regex(/[0-9]/, 'يجب أن تحتوي رقمًا');

export const userSchema = z.object({
  full_name: z.string().trim().min(3, 'الاسم مطلوب').max(120),
  national_id: nationalIdField,
  role: z.enum(['owner', 'coordinator', 'teacher', 'supervisor']),
  phone: z.union([z.literal(''), z.string().regex(/^[0-9+ ]{7,20}$/, 'رقم جوال غير صحيح')]).optional(),
  job_title: optText(120), specialty: optText(120), employee_no: optText(30),
});
export type UserForm = z.input<typeof userSchema>;

export const loginSchema = z.object({
  national_id: nationalIdField,
  password: z.string().min(1, 'أدخلي كلمة المرور'),
});

export const codeSchema = z.object({
  code: z.string().trim().transform((v) => v.toUpperCase().replace(/[\s\-_]/g, '')).pipe(z.string().regex(/^[A-HJ-NP-Z2-9]{8}$/, 'رمز التفعيل 8 أحرف/أرقام')),
});

export const activateSchema = z.object({
  national_id: nationalIdField,
  code: codeSchema.shape.code,
  password: passwordField,
  confirm: z.string(),
}).refine((v) => v.password === v.confirm, { message: 'كلمتا المرور غير متطابقتين', path: ['confirm'] });

export const setupSchema = z.object({
  full_name: z.string().trim().min(3, 'الاسم مطلوب'),
  national_id: nationalIdField,
  job_title: z.enum(['مديرة المدرسة', 'رائدة النشاط']),
  school_name: z.string().trim().min(3, 'اسم المدرسة مطلوب').max(200),
  password: passwordField,
  confirm: z.string(),
}).refine((v) => v.password === v.confirm, { message: 'كلمتا المرور غير متطابقتين', path: ['confirm'] });

export const changePasswordSchema = z.object({ password: passwordField, confirm: z.string() })
  .refine((v) => v.password === v.confirm, { message: 'كلمتا المرور غير متطابقتين', path: ['confirm'] });

export const linkSchema = z.object({ url: httpsUrl.refine((v) => v !== '', 'الرابط مطلوب'), caption: optText(500) });

/** تحويل قيم النموذج لقيم قاعدة البيانات: الفارغ → null، النص متعدد الأسطر → مصفوفة */
export function emptyToNull<T extends Record<string, unknown>>(obj: T): { [K in keyof T]: T[K] | null } {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) out[k] = v === '' || v === undefined ? null : v;
  return out as { [K in keyof T]: T[K] | null };
}

export function linesToArray(text: string | null | undefined): string[] {
  return (text ?? '').split(/\r?\n/).map((s) => s.trim()).filter(Boolean).slice(0, 50);
}
