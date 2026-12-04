export interface Breakdown {
  totals: { programs: number; executed: number; overdue: number; pending: number; beneficiaries: number; expected_beneficiaries: number; evidence: number; avg_achievement: number | null; avg_satisfaction: number | null };
  by_teacher: { teacher_id: string; name: string; total: number; executed: number; overdue: number; beneficiaries: number; progress: number }[];
  collaboration: { teacher_id: string; name: string; programs: number }[];
  by_field: { name: string; total: number; executed: number; beneficiaries: number }[];
  by_month: { month: string; total: number; executed: number; beneficiaries: number }[];
  by_status: { status: string; count: number }[];
  impact: { title: string; code: string; tool: string; pre_score: number | null; post_score: number | null; improvement_pct: number | null; responses: number; avg_satisfaction: number | null }[];
}
export interface IndicatorsSummary { total: number; avg_progress: number; by_level: Record<string, number>; by_domain: { domain: string; total: number; avg_progress: number; completed: number }[] }
