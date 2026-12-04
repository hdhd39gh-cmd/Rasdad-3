// تحويل صفوف Excel إلى سجلات صالحة مع تقرير أخطاء لكل صف (يُستخدم في استيراد البرامج والمؤشرات والمستخدمات)
import { IMPACT_TOOL_LABELS, PRIORITY_LABELS, PROGRAM_TYPE_LABELS, ROLE_LABELS } from './constants';
import type { Field, ProgramType, ImpactTool, Priority, AppRole } from './types';
import { safeUrl, plainText } from './sanitize';

const reverse = <T extends string>(m: Record<T, string>) => Object.fromEntries(Object.entries(m).map(([k, v]) => [String(v).trim(), k])) as Record<string, T>;
const TYPE_BY_LABEL = reverse(PROGRAM_TYPE_LABELS);
const TOOL_BY_LABEL = reverse(IMPACT_TOOL_LABELS);
const PRIORITY_BY_LABEL = reverse(PRIORITY_LABELS);
const ROLE_BY_LABEL: Record<string, AppRole> = { ...reverse(ROLE_LABELS), 'مشرفة': 'supervisor', 'مراجعة': 'supervisor', 'رائدة نشاط': 'coordinator', 'منسقة': 'coordinator' };

export interface ImportResult<T> { valid: T[]; errors: { row: number; message: string }[] }

function toDate(s: string): string | null {
  if (!s) return null;
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const m = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(s);
  if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  return null;
}
function toInt(s: string): number | null {
  const n = Number(String(s).replace(/[^\d.]/g, ''));
  return s && Number.isFinite(n) ? Math.round(n) : null;
}

export function mapProgramRows(rows: Record<string, string>[], fields: Field[]): ImportResult<Record<string, unknown>> {
  const out: ImportResult<Record<string, unknown>> = { valid: [], errors: [] };
  rows.forEach((r, i) => {
    const row = i + 2;
    const title = plainText(r.title);
    if (title.length < 3) { out.errors.push({ row, message: 'اسم البرنامج مفقود أو قصير' }); return; }
    const type = (TYPE_BY_LABEL[r.program_type?.trim()] ?? (Object.keys(PROGRAM_TYPE_LABELS).includes(r.program_type) ? r.program_type : 'program')) as ProgramType;
    const field = fields.find((f) => f.name.trim() === r.field?.trim());
    const ref = r.reference_url ? safeUrl(r.reference_url) : null;
    if (r.reference_url && !ref) { out.errors.push({ row, message: 'الرابط المرجعي يجب أن يبدأ بـ https://' }); return; }
    const date = toDate(r.start_date);
    if (r.start_date && !date) { out.errors.push({ row, message: 'صيغة التاريخ غير صحيحة (استخدمي YYYY-MM-DD)' }); return; }
    out.valid.push({
      title: title.slice(0, 200), program_type: type, field_id: field?.id ?? null,
      description: plainText(r.description).slice(0, 4000) || null, general_goal: plainText(r.general_goal).slice(0, 2000) || null,
      detailed_goals: plainText(r.detailed_goals).split(/[\n،;]+/).map((s) => s.trim()).filter(Boolean).slice(0, 30),
      target_group: plainText(r.target_group).slice(0, 300) || null,
      grades: (r.grades ?? '').split(/[,،\s]+/).filter((g) => /^[1-6]$/.test(g)),
      expected_beneficiaries: toInt(r.expected_beneficiaries), start_date: date, location: plainText(r.location).slice(0, 200) || null,
      duration_label: plainText(r.duration_label).slice(0, 60) || null, resources: plainText(r.resources).slice(0, 2000) || null,
      budget: toInt(r.budget), success_indicator: plainText(r.success_indicator).slice(0, 1000) || null,
      impact_tool: (TOOL_BY_LABEL[r.impact_tool?.trim()] ?? null) as ImpactTool | null, reference_url: ref,
      priority: (PRIORITY_BY_LABEL[r.priority?.trim()] ?? 'medium') as Priority, is_bank_template: true,
    });
  });
  return out;
}

export function mapUserRows(rows: Record<string, string>[]): ImportResult<Record<string, string>> {
  const out: ImportResult<Record<string, string>> = { valid: [], errors: [] };
  const seen = new Set<string>();
  rows.forEach((r, i) => {
    const row = i + 2;
    const name = plainText(r.full_name);
    if (name.length < 3) { out.errors.push({ row, message: 'الاسم مفقود' }); return; }
    const nid = String(r.national_id ?? '').replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/\D/g, '');
    if (!/^[12][0-9]{9}$/.test(nid)) { out.errors.push({ row, message: 'رقم الهوية غير صحيح (10 أرقام يبدأ بـ 1 أو 2)' }); return; }
    if (seen.has(nid)) { out.errors.push({ row, message: 'رقم الهوية مكرر في الملف' }); return; }
    const role = r.role?.trim() ? ROLE_BY_LABEL[r.role.trim()] : 'teacher';
    if (!role || role === 'owner') { out.errors.push({ row, message: `صلاحية غير صالحة: ${r.role}` }); return; }
    seen.add(nid);
    const phone = (r.phone ?? '').replace(/[^\d+ ]/g, '');
    out.valid.push({
      full_name: name.slice(0, 120), national_id: nid, role, phone: /^[0-9+ ]{7,20}$/.test(phone) ? phone : '',
      job_title: plainText(r.job_title).slice(0, 120) || (role === 'teacher' ? 'معلمة' : ''), specialty: plainText(r.specialty).slice(0, 120), employee_no: plainText(r.employee_no).slice(0, 30),
    });
  });
  return out;
}

export function mapIndicatorRows(rows: Record<string, string>[]): ImportResult<Record<string, unknown>> {
  const out: ImportResult<Record<string, unknown>> = { valid: [], errors: [] };
  rows.forEach((r, i) => {
    const row = i + 2;
    if (!r.number || !r.domain || !r.text) { out.errors.push({ row, message: 'رقم المؤشر والمجال والنص مطلوبة' }); return; }
    out.valid.push({
      number: plainText(r.number).slice(0, 20), standard: plainText(r.standard).slice(0, 200) || null, domain: plainText(r.domain).slice(0, 120),
      text: plainText(r.text).slice(0, 1000), requirement: plainText(r.requirement).slice(0, 2000) || null, due_date: toDate(r.due_date),
    });
  });
  return out;
}
