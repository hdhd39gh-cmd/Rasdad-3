// ملفات المعلمات: قائمة المعلمات مع إحصاء البرامج والتقارير (المعلمة ترى ملفها فقط)
import { Link, Navigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { FolderOpen } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { unwrap, toArabicError } from '@/lib/errors';
import { useAuth } from '@/auth/AuthProvider';
import { useProfiles } from '@/hooks/useLookups';
import { Card, ErrorState, PageHeader, ProgressBar, Spinner } from '@/components/ui/ui';
import type { Breakdown } from '@/lib/statsTypes';
import { ROLE_LABELS } from '@/lib/constants';

export default function TeachersPage() {
  const { profile } = useAuth();
  const teachers = useProfiles(['teacher', 'coordinator']);
  const stats = useQuery({ queryKey: ['breakdown', 'teachers'], enabled: profile?.role !== 'teacher', queryFn: async () => unwrap(await supabase.rpc('stats_breakdown')) as Breakdown });
  if (profile?.role === 'teacher') return <Navigate to={`/teachers/${profile.id}`} replace />;
  if (teachers.isError) return <ErrorState message={toArabicError(teachers.error)} />;
  if (!teachers.data) return <Spinner />;
  return (
    <div>
      <PageHeader icon={FolderOpen} title="ملفات المعلمات" description="ملف إنجاز كل معلمة: البرامج والتقارير والشواهد والمستندات" />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {teachers.data.map((t) => {
          const s = stats.data?.by_teacher.find((x) => x.teacher_id === t.id);
          const c = stats.data?.collaboration.find((x) => x.teacher_id === t.id);
          return (
            <Link key={t.id} to={`/teachers/${t.id}`} className="block rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500">
              <Card className="h-full hover:ring-brand-300">
                <div className="flex items-center gap-3">
                  <div className="grid size-11 place-items-center rounded-full bg-brand-100 text-lg font-bold text-brand-800">{t.full_name.trim()[0]}</div>
                  <div className="min-w-0"><p className="truncate font-bold text-stone-900">{t.full_name}</p><p className="text-xs text-stone-500">{t.specialty ?? t.job_title ?? ROLE_LABELS[t.role]}</p></div>
                </div>
                <div className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
                  <div className="rounded-lg bg-sand-50 p-2"><b className="block text-base">{s?.total ?? 0}</b>منفذة</div>
                  <div className="rounded-lg bg-sand-50 p-2"><b className="block text-base">{c?.programs ?? 0}</b>متعاونة</div>
                  <div className="rounded-lg bg-sand-50 p-2"><b className="block text-base">{s?.executed ?? 0}</b>معتمد</div>
                </div>
                <ProgressBar value={s?.progress ?? 0} className="mt-3" />
              </Card>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
