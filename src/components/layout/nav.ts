// عناصر القائمة الجانبية الثمانية عشر وصلاحيات ظهور كل عنصر
import {
  Home, Gauge, ClipboardList, CalendarHeart, UserPlus, ListTodo, FileText, BadgeCheck, FolderOpen, Images,
  TrendingUp, Target, CalendarDays, BarChart3, Users, PenTool, History, Settings, type LucideIcon,
} from 'lucide-react';
import type { AppRole } from '@/lib/types';
import { P } from '@/lib/permissions';

export interface NavItem { to: string; label: string; icon: LucideIcon; perms?: string[]; roles?: AppRole[] }

export const NAV: NavItem[] = [
  { to: '/', label: 'الرئيسية', icon: Home },
  { to: '/kpis', label: 'لوحة المؤشرات', icon: Gauge, perms: [P.statsAll] },
  { to: '/plans', label: 'خطط النشاط', icon: ClipboardList, roles: ['owner', 'coordinator', 'supervisor', 'teacher'] },
  { to: '/programs', label: 'البرامج والمناسبات', icon: CalendarHeart, roles: ['owner', 'coordinator', 'supervisor'] },
  { to: '/assignments', label: 'إسناد البرامج للمعلمات', icon: UserPlus, perms: [P.programsAssign] },
  { to: '/my-tasks', label: 'مهامي وبرامجي', icon: ListTodo },
  { to: '/reports', label: 'تقارير التنفيذ', icon: FileText },
  { to: '/reviews', label: 'المراجعة والاعتماد', icon: BadgeCheck, perms: [P.reportsReview, P.reportsApprove, P.reportsSupervise] },
  { to: '/teachers', label: 'ملفات المعلمات', icon: FolderOpen },
  { to: '/evidence', label: 'الشواهد والمرفقات', icon: Images },
  { to: '/impact', label: 'قياس الأثر', icon: TrendingUp },
  { to: '/indicators', label: 'مؤشرات التقويم الخارجي', icon: Target },
  { to: '/calendar', label: 'التقويم الزمني', icon: CalendarDays },
  { to: '/statistics', label: 'التقارير والإحصاءات', icon: BarChart3, perms: [P.statsAll] },
  { to: '/users', label: 'المستخدمون والصلاحيات', icon: Users, perms: [P.usersManage, P.codesManage] },
  { to: '/signatures', label: 'التوقيع والختم', icon: PenTool, perms: [P.signaturesManage, P.signaturesOwn] },
  { to: '/audit', label: 'سجل العمليات', icon: History, perms: [P.auditRead] },
  { to: '/settings', label: 'الإعدادات والنسخ الاحتياطي', icon: Settings, perms: [P.settingsManage, P.backupExport] },
];

export function visibleNav(role: AppRole, can: (p: string) => boolean): NavItem[] {
  return NAV.filter((n) => (!n.roles || n.roles.includes(role)) && (!n.perms || n.perms.some(can)));
}
