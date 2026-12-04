// إنشاء المديرة الأولى مرة واحدة باستخدام رمز إعداد سري، ثم يُغلق الرابط نهائيًا
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { z } from 'zod';
import { CheckCircle2, Lock } from 'lucide-react';
import { callFunction } from '@/lib/api';
import { setupSchema } from '@/lib/validation';
import { toArabicError } from '@/lib/errors';
import { Button, Field, Input, Spinner } from '@/components/ui/ui';

type F = z.infer<typeof setupSchema>;

export default function SetupPage() {
  const status = useQuery({ queryKey: ['setup-status'], queryFn: () => callFunction<{ completed: boolean }>('bootstrap-admin', undefined, { method: 'GET', auth: false }) });
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const form = useForm<F>({ resolver: zodResolver(setupSchema) });
  const e = form.formState.errors;

  async function submit(v: F) {
    setError(null);
    try {
      await callFunction('bootstrap-admin', { setup_token: v.setup_token, full_name: v.full_name, email: v.email, password: v.password, school_name: v.school_name }, { auth: false });
      setDone(true);
    } catch (err) { setError(toArabicError(err)); }
  }

  return (
    <div className="grid min-h-dvh place-items-center bg-gradient-to-br from-brand-900 to-brand-950 p-4">
      <main className="w-full max-w-lg rounded-3xl bg-white p-6 shadow-2xl sm:p-8">
        <h1 className="text-xl font-extrabold text-brand-900">إعداد المنصة لأول مرة</h1>
        <p className="mt-1 text-sm text-stone-600">إنشاء حساب مديرة المدرسة (المالك). يُستخدم هذا الرابط مرة واحدة ثم يُغلق.</p>
        {status.isLoading ? <Spinner /> : done ? (
          <div className="mt-6 text-center">
            <CheckCircle2 className="mx-auto size-12 text-emerald-600" />
            <p className="mt-3 font-bold text-emerald-800">تم إنشاء حساب المديرة وإغلاق رابط الإعداد</p>
            <Link to="/login" className="mt-4 inline-block rounded-xl bg-brand-700 px-5 py-2.5 text-sm font-semibold text-white">الانتقال لتسجيل الدخول</Link>
          </div>
        ) : status.data?.completed ? (
          <div className="mt-6 text-center">
            <Lock className="mx-auto size-10 text-stone-400" />
            <p className="mt-3 font-semibold text-stone-700">تم إعداد المنصة مسبقًا، ورابط الإعداد مغلق.</p>
            <Link to="/login" className="mt-4 inline-block text-sm font-semibold text-brand-700 underline">تسجيل الدخول</Link>
          </div>
        ) : (
          <form onSubmit={form.handleSubmit(submit)} className="mt-6 space-y-4" noValidate>
            {(status.isError || error) && <p role="alert" className="rounded-xl bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-800">{error ?? toArabicError(status.error)}</p>}
            <Field label="رمز الإعداد السري (SETUP_TOKEN)" hint="القيمة التي ضبطتِها في أسرار Supabase" error={e.setup_token?.message} required>
              {(p) => <Input {...p} type="password" dir="ltr" autoComplete="off" {...form.register('setup_token')} />}
            </Field>
            <Field label="اسم المدرسة" error={e.school_name?.message} required>{(p) => <Input {...p} {...form.register('school_name')} />}</Field>
            <Field label="اسم مديرة المدرسة" error={e.full_name?.message} required>{(p) => <Input {...p} autoComplete="name" {...form.register('full_name')} />}</Field>
            <Field label="البريد الإلكتروني" error={e.email?.message} required>{(p) => <Input {...p} type="email" dir="ltr" autoComplete="username" {...form.register('email')} />}</Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="كلمة المرور" hint="10 أحرف على الأقل، حروف وأرقام" error={e.password?.message} required>{(p) => <Input {...p} type="password" dir="ltr" autoComplete="new-password" {...form.register('password')} />}</Field>
              <Field label="تأكيد كلمة المرور" error={e.confirm?.message} required>{(p) => <Input {...p} type="password" dir="ltr" autoComplete="new-password" {...form.register('confirm')} />}</Field>
            </div>
            <Button type="submit" size="lg" className="w-full" loading={form.formState.isSubmitting}>إنشاء حساب المديرة</Button>
          </form>
        )}
      </main>
    </div>
  );
}
