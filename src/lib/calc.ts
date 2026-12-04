// حسابات نسب الإنجاز والأثر والتحليل الآلي المبني على البيانات فقط

import type { ReportStatus } from './types';

/** نسبة تقدم البرنامج حسب حالة تقريره (مطابقة لعرض v_programs) */
export function programProgress(reportStatus: ReportStatus | null, assigned: boolean): number {
  switch (reportStatus) {
    case 'approved': case 'archived': return 100;
    case 'recommended': return 85;
    case 'submitted': case 'under_review': return 70;
    case 'returned': return 50;
    case 'draft': return 30;
    default: return assigned ? 10 : 0;
  }
}

/** نسبة الإنجاز العامة = متوسط تقدم البرامج المسندة */
export function overallCompletion(items: { progress: number; assigned: boolean }[]): number {
  const a = items.filter((i) => i.assigned);
  if (!a.length) return 0;
  return Math.round(a.reduce((s, i) => s + i.progress, 0) / a.length);
}

export function percent(part: number, total: number): number {
  if (!total || total <= 0) return 0;
  return Math.round((part / total) * 1000) / 10;
}

/** نسبة التحسن بين القبلي والبعدي: (بعدي - قبلي) / قبلي × 100 */
export function improvementPct(pre: number | null | undefined, post: number | null | undefined): number | null {
  if (pre == null || post == null || !Number.isFinite(pre) || !Number.isFinite(post)) return null;
  if (pre === 0) return post === 0 ? 0 : null;
  return Math.round(((post - pre) / pre) * 1000) / 10;
}

/** الفرق المطلق بالنقاط */
export function gainPoints(pre: number | null | undefined, post: number | null | undefined): number | null {
  if (pre == null || post == null) return null;
  return Math.round((post - pre) * 10) / 10;
}

export function average(values: (number | null | undefined)[]): number | null {
  const v = values.filter((x): x is number => typeof x === 'number' && Number.isFinite(x));
  if (!v.length) return null;
  return Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 100) / 100;
}

/** درجة من 100 لإجابات التقييم (1-5) ونعم/لا */
export function responseScore(answers: (number | boolean)[]): number | null {
  const r = answers.map((a) => (typeof a === 'boolean' ? (a ? 5 : 1) : a)).filter((n) => n >= 1 && n <= 5);
  if (!r.length) return null;
  return Math.round((r.reduce((a, b) => a + b, 0) / r.length / 5) * 10000) / 100;
}

export interface ImpactInput {
  pre: number | null; post: number | null; avgSatisfaction: number | null; responses: number;
  participationRate: number | null; targetCount?: number | null;
}

export type ImpactLevel = 'high' | 'medium' | 'low' | 'insufficient';

/** تصنيف الأثر بناءً على البيانات المتاحة فقط */
export function impactLevel(i: ImpactInput): ImpactLevel {
  const imp = improvementPct(i.pre, i.post);
  const signals: number[] = [];
  if (imp != null) signals.push(imp >= 20 ? 3 : imp >= 5 ? 2 : 1);
  if (i.avgSatisfaction != null && i.responses >= 3) signals.push(i.avgSatisfaction >= 4.2 ? 3 : i.avgSatisfaction >= 3.4 ? 2 : 1);
  if (i.participationRate != null) signals.push(i.participationRate >= 80 ? 3 : i.participationRate >= 50 ? 2 : 1);
  if (!signals.length) return 'insufficient';
  const avg = signals.reduce((a, b) => a + b, 0) / signals.length;
  return avg >= 2.5 ? 'high' : avg >= 1.75 ? 'medium' : 'low';
}

export const IMPACT_LEVEL_LABELS: Record<ImpactLevel, string> = {
  high: 'أثر مرتفع', medium: 'أثر متوسط', low: 'أثر محدود', insufficient: 'بيانات غير كافية',
};

/** تحليل نصي مختصر مبني على الأرقام فقط (دون افتراضات) + توصيات مرتبطة بالنتيجة */
export function impactAnalysis(i: ImpactInput): { level: ImpactLevel; summary: string[]; recommendations: string[] } {
  const level = impactLevel(i);
  const summary: string[] = [];
  const rec: string[] = [];
  const imp = improvementPct(i.pre, i.post);
  if (i.pre != null && i.post != null) {
    summary.push(`ارتفع متوسط الأداء من ${i.pre} إلى ${i.post}` + (imp != null ? ` بنسبة تحسن ${imp}%.` : '.'));
    if (imp != null && imp < 5) rec.push('مراجعة أساليب التنفيذ لأن التحسن بين القياس القبلي والبعدي محدود.');
    if (imp != null && imp >= 20) rec.push('تعميم البرنامج على صفوف أخرى لتحقيقه تحسنًا واضحًا.');
  } else {
    rec.push('إضافة قياس قبلي وبعدي في التنفيذ القادم لقياس التحسن بدقة.');
  }
  if (i.responses > 0) {
    summary.push(`عدد الاستجابات ${i.responses}` + (i.avgSatisfaction != null ? ` بمتوسط رضا ${i.avgSatisfaction} من 5.` : '.'));
    if (i.avgSatisfaction != null && i.avgSatisfaction < 3.4) rec.push('دراسة أسباب انخفاض الرضا وإشراك الطالبات في تصميم البرنامج.');
    if (i.targetCount && i.responses < i.targetCount * 0.3) rec.push('رفع نسبة الاستجابة للاستبانة لزيادة موثوقية النتائج.');
  } else {
    rec.push('نشر رابط الاستبانة أو رمز QR لجمع آراء المستفيدات.');
  }
  if (i.participationRate != null) {
    summary.push(`بلغت نسبة المشاركة ${i.participationRate}%.`);
    if (i.participationRate < 50) rec.push('تحسين الإعلان المسبق واختيار توقيت مناسب لرفع المشاركة.');
  }
  if (level === 'high' && !rec.length) rec.push('الاستمرار في البرنامج وتوثيقه كممارسة متميزة.');
  return { level, summary, recommendations: rec };
}

/** نسبة اكتمال المؤشرات */
export function indicatorsCompletion(items: { level: string; progress: number }[]) {
  const total = items.length;
  const completed = items.filter((i) => i.level === 'completed').length;
  const avg = total ? Math.round(items.reduce((s, i) => s + (i.progress ?? 0), 0) / total) : 0;
  return { total, completed, completedPct: percent(completed, total), avgProgress: avg };
}
