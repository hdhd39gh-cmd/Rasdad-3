// التحقق من النسخة المعتمدة عبر QR: بيانات مختصرة غير شخصية للجميع، وفتح التقرير الكامل حسب الصلاحية
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { BadgeCheck, XCircle } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/auth/AuthProvider';
import { formatBoth } from '@/lib/dates';
import { Spinner } from '@/components/ui/ui';

export default function VerifyPage() {
  const { token } = useParams();
  const { session } = useAuth();
  const valid = /^[0-9a-f-]{36}$/i.test(token ?? '');
  const q = useQuery({
    queryKey: ['verify', token],
    enabled: valid,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('verify_report', { p_token: token });
      if (error) throw error;
      return data as { valid: boolean; report_id: string; program_code: string; program_title: string; version: number; approved_at: string } | null;
    },
  });
  return (
    <div className="grid min-h-dvh place-items-center bg-sand-50 p-4">
      <main className="w-full max-w-md rounded-3xl bg-white p-8 text-center shadow ring-1 ring-stone-200">
        <img src="/logo.svg" alt="" className="mx-auto size-14 rounded-2xl" />
        <h1 className="mt-3 text-lg font-extrabold text-brand-900">التحقق من تقرير معتمد</h1>
        {q.isLoading ? <Spinner /> : q.data?.valid ? (
          <div className="mt-5">
            <BadgeCheck className="mx-auto size-14 text-emerald-600" aria-hidden />
            <p className="mt-2 font-bold text-emerald-800">نسخة معتمدة وصحيحة</p>
            <dl className="mt-4 space-y-2 text-sm">
              <div><dt className="text-stone-500">البرنامج</dt><dd className="font-bold">{q.data.program_title}</dd></div>
              <div><dt className="text-stone-500">الرمز</dt><dd dir="ltr">{q.data.program_code}</dd></div>
              <div><dt className="text-stone-500">رقم النسخة</dt><dd>{q.data.version}</dd></div>
              <div><dt className="text-stone-500">تاريخ الاعتماد</dt><dd>{formatBoth(q.data.approved_at)}</dd></div>
            </dl>
            <Link to={session ? `/reports/${q.data.report_id}` : '/login'} className="mt-5 inline-block rounded-xl bg-brand-700 px-4 py-2 text-sm font-semibold text-white">
              {session ? 'فتح التقرير (حسب صلاحيتك)' : 'سجلي الدخول لعرض التقرير'}
            </Link>
          </div>
        ) : (
          <div className="mt-5">
            <XCircle className="mx-auto size-14 text-rose-600" aria-hidden />
            <p className="mt-2 font-bold text-rose-800">لم يتم العثور على نسخة معتمدة بهذا الرمز</p>
          </div>
        )}
      </main>
    </div>
  );
}
