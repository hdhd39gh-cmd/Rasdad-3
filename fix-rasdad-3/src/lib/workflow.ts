// قواعد سير العمل (مطابقة لدوال قاعدة البيانات) لتحديد الأزرار المتاحة — الفرض الفعلي في الخادم.
import type { AppRole, ReportStatus } from './types';

export type ReportAction = 'edit' | 'submit' | 'start_review' | 'return' | 'recommend' | 'approve' | 'note' | 'endorse' | 'archive' | 'download_official';

export interface WorkflowContext {
  status: ReportStatus;
  isAuthor: boolean;
  role: AppRole;
  perms: Set<string>;
}

export const TRANSITIONS: Record<ReportStatus, ReportStatus[]> = {
  draft: ['submitted'],
  submitted: ['under_review', 'returned', 'recommended', 'approved'],
  under_review: ['returned', 'recommended', 'approved'],
  returned: ['submitted'],
  recommended: ['returned', 'approved'],
  approved: ['archived'],
  archived: [],
};

export function canTransition(from: ReportStatus, to: ReportStatus): boolean {
  return TRANSITIONS[from].includes(to);
}

export function isEditable(status: ReportStatus): boolean {
  return status === 'draft' || status === 'returned';
}

export function availableActions(ctx: WorkflowContext): ReportAction[] {
  const a: ReportAction[] = [];
  const { status, isAuthor, perms } = ctx;
  if (isAuthor && isEditable(status)) a.push('edit', 'submit');
  if (perms.has('reports.review')) {
    if (status === 'submitted') a.push('start_review');
    if (['submitted', 'under_review'].includes(status)) a.push('recommend');
  }
  if ((perms.has('reports.review') || perms.has('reports.approve_final')) && ['submitted', 'under_review', 'recommended'].includes(status)) a.push('return');
  if (perms.has('reports.approve_final') && ['submitted', 'under_review', 'recommended'].includes(status)) a.push('approve');
  if (perms.has('reports.approve_final') && status === 'approved') a.push('archive');
  if (perms.has('reports.review') || perms.has('reports.supervise')) a.push('note');
  if (perms.has('reports.supervise')) a.push('endorse');
  // المعلمة لا تنزّل النسخة الرسمية إلا بعد الاعتماد
  if (status === 'approved' || status === 'archived') a.push('download_official');
  return a;
}
