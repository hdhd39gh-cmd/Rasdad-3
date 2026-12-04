import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from './AuthProvider';
import { FullPageSpinner, EmptyState } from '@/components/ui/ui';
import { ShieldAlert } from 'lucide-react';

/** يتطلب جلسة صالحة وملفًا نشطًا */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { session, profile, loading, manualSignOut } = useAuth();
  const loc = useLocation();
  if (loading) return <FullPageSpinner />;
  if (!session || !profile) return <Navigate to="/login" replace state={manualSignOut ? undefined : { from: loc.pathname }} />;
  return <>{children}</>;
}

/** إخفاء الصفحة لمن لا تملك الصلاحية (الحماية الفعلية في RLS والخادم) */
export function RequirePerm({ perm, anyOf, children }: { perm?: string; anyOf?: string[]; children: ReactNode }) {
  const { can } = useAuth();
  const ok = perm ? can(perm) : anyOf ? anyOf.some(can) : true;
  if (!ok) return <EmptyState icon={ShieldAlert} title="لا تملكين صلاحية الوصول لهذه الصفحة" description="تواصلي مع مديرة المدرسة إن كنتِ تحتاجين هذه الصلاحية." />;
  return <>{children}</>;
}
