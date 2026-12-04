// مفاتيح الصلاحيات المطابقة لجدول permissions. الواجهة تستخدمها للعرض فقط؛ الفرض الحقيقي في RLS والخادم.
export const P = {
  usersManage: 'users.manage', codesManage: 'codes.manage', settingsManage: 'settings.manage', backupExport: 'backup.export',
  auditRead: 'audit.read', signaturesManage: 'signatures.manage', signaturesOwn: 'signatures.own',
  plansManage: 'plans.manage', plansApprove: 'plans.approve', programsManage: 'programs.manage', programsAssign: 'programs.assign',
  reportsReview: 'reports.review', reportsApprove: 'reports.approve_final', reportsSupervise: 'reports.supervise',
  indicatorsManage: 'indicators.manage', foldersManage: 'folders.manage', documentsUpload: 'documents.upload', statsAll: 'stats.read_all',
} as const;
export type PermKey = (typeof P)[keyof typeof P];
