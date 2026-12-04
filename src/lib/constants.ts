// المسميات العربية والألوان لكل الحالات والأنواع — قابلة للتخصيص من الإعدادات (status_labels / program_types)
import type { AppRole, ImpactTool, IndicatorLevel, Occasion, PlanStatus, Priority, ProgramStatus, ProgramType, ReportStatus } from './types';

export const ROLE_LABELS: Record<AppRole, string> = {
  owner: 'مديرة المدرسة', coordinator: 'رائدة النشاط', teacher: 'معلمة', supervisor: 'مشرفة / مراجعة',
};

/** الحالات الموحدة المعروضة في الواجهة: مسودة، مسند، قيد التنفيذ، مرسل، تحت المراجعة، معاد للتعديل، معتمد، مؤرشف */
export const STATUS_LABELS: Record<string, string> = {
  draft: 'مسودة', assigned: 'مسند', in_progress: 'قيد التنفيذ', executed: 'منفذ', submitted: 'مرسل',
  under_review: 'تحت المراجعة', returned: 'معاد للتعديل', recommended: 'موصى بالاعتماد', approved: 'معتمد', archived: 'مؤرشف',
  pending_approval: 'بانتظار الاعتماد', unassigned: 'غير مسند', none: 'لم يبدأ',
};

/** فئات Tailwind لكل حالة — ألوان واضحة مع تباين كافٍ */
export const STATUS_TONES: Record<string, string> = {
  draft: 'bg-stone-100 text-stone-700 ring-stone-300',
  unassigned: 'bg-stone-100 text-stone-600 ring-stone-300',
  none: 'bg-stone-100 text-stone-600 ring-stone-300',
  assigned: 'bg-sky-50 text-sky-800 ring-sky-300',
  in_progress: 'bg-indigo-50 text-indigo-800 ring-indigo-300',
  submitted: 'bg-amber-50 text-amber-800 ring-amber-300',
  under_review: 'bg-orange-50 text-orange-800 ring-orange-300',
  pending_approval: 'bg-orange-50 text-orange-800 ring-orange-300',
  returned: 'bg-rose-50 text-rose-800 ring-rose-300',
  recommended: 'bg-teal-50 text-teal-800 ring-teal-300',
  approved: 'bg-emerald-50 text-emerald-800 ring-emerald-300',
  executed: 'bg-emerald-50 text-emerald-800 ring-emerald-300',
  archived: 'bg-zinc-200 text-zinc-700 ring-zinc-400',
};

export const STATUS_CHART_COLORS: Record<string, string> = {
  draft: '#a8a29e', unassigned: '#d6d3d1', assigned: '#0284c7', in_progress: '#4f46e5', submitted: '#d97706',
  under_review: '#ea580c', returned: '#e11d48', recommended: '#0d9488', approved: '#059669', archived: '#71717a', executed: '#059669',
};

export const REPORT_STATUSES: ReportStatus[] = ['draft', 'submitted', 'under_review', 'returned', 'recommended', 'approved', 'archived'];
export const PROGRAM_STATUSES: ProgramStatus[] = ['draft', 'assigned', 'in_progress', 'executed', 'archived'];
export const PLAN_STATUSES: PlanStatus[] = ['draft', 'pending_approval', 'approved', 'archived'];

export const PROGRAM_TYPE_LABELS: Record<ProgramType, string> = {
  program: 'برنامج', initiative: 'مبادرة', occasion: 'مناسبة', competition: 'مسابقة', campaign: 'حملة',
  workshop: 'ورشة', visit: 'زيارة', volunteering: 'تطوع', other: 'أخرى',
};

export const IMPACT_TOOL_LABELS: Record<ImpactTool, string> = {
  survey: 'استبانة', observation: 'ملاحظة', pre_post_test: 'اختبار قبلي وبعدي', interview: 'مقابلة',
  participation_rate: 'نسبة مشاركة', other: 'أخرى',
};

export const INDICATOR_LEVEL_LABELS: Record<IndicatorLevel, string> = {
  not_started: 'غير مبدوء', in_progress: 'قيد الاستكمال', completed: 'مكتمل', needs_improvement: 'يحتاج تحسين',
};
export const INDICATOR_LEVEL_TONES: Record<IndicatorLevel, string> = {
  not_started: 'bg-stone-100 text-stone-700 ring-stone-300', in_progress: 'bg-amber-50 text-amber-800 ring-amber-300',
  completed: 'bg-emerald-50 text-emerald-800 ring-emerald-300', needs_improvement: 'bg-rose-50 text-rose-800 ring-rose-300',
};

export const PRIORITY_LABELS: Record<Priority, string> = { low: 'منخفضة', medium: 'متوسطة', high: 'عالية' };
export const OCCASION_LABELS: Record<Occasion, string> = { national: 'وطنية', international: 'عالمية', religious: 'دينية', school: 'مدرسية' };
export const GRADES = ['1', '2', '3', '4', '5', '6'];
export const GRADE_LABELS: Record<string, string> = { '1': 'الأول', '2': 'الثاني', '3': 'الثالث', '4': 'الرابع', '5': 'الخامس', '6': 'السادس' };

export const PAGE_SIZE = 20;

/** مسمى الحالة مع دعم التخصيص من الإعدادات */
export function statusLabel(status: string | null | undefined, custom?: Record<string, string>): string {
  if (!status) return STATUS_LABELS.none;
  return custom?.[status] || STATUS_LABELS[status] || status;
}
