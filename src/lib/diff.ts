// مقارنة نسختين من التقرير (لقطات report_versions) وإظهار الحقول المتغيرة فقط
export const REPORT_FIELD_LABELS: Record<string, string> = {
  executed_on: 'تاريخ التنفيذ', executed_time: 'وقت التنفيذ', location: 'المكان', executors: 'المنفذة', collaborators_text: 'المتعاونات',
  target_group: 'الفئة المستهدفة', actual_beneficiaries: 'عدد المستفيدات', objectives: 'الأهداف', steps: 'خطوات التنفيذ', activities: 'الأنشطة',
  resources_used: 'الموارد', results: 'النتائج', strengths: 'نقاط القوة', challenges: 'التحديات', solutions: 'الحلول', recommendations: 'التوصيات',
  goals_achievement_pct: 'نسبة تحقق الأهداف', impact_tool: 'أداة القياس', pre_score: 'القياس القبلي', post_score: 'القياس البعدي', satisfaction: 'الرضا',
  attachments: 'الشواهد',
};

export interface FieldDiff { key: string; label: string; before: string; after: string }

function show(v: unknown): string {
  if (v == null || v === '') return '—';
  if (Array.isArray(v)) return `${v.length} عنصر`;
  return String(v);
}

export function diffSnapshots(a: Record<string, unknown>, b: Record<string, unknown>): FieldDiff[] {
  const out: FieldDiff[] = [];
  for (const key of Object.keys(REPORT_FIELD_LABELS)) {
    const va = a?.[key];
    const vb = b?.[key];
    const same = key === 'attachments'
      ? JSON.stringify(((va as { id: string }[]) ?? []).map((x) => x.id).sort()) === JSON.stringify(((vb as { id: string }[]) ?? []).map((x) => x.id).sort())
      : String(va ?? '') === String(vb ?? '');
    if (!same) out.push({ key, label: REPORT_FIELD_LABELS[key], before: show(va), after: show(vb) });
  }
  return out;
}
