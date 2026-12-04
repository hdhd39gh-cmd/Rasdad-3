// التسجيل أول مرة: مسؤولة المنصة (مديرة المدرسة أو رائدة النشاط). يعمل مرة واحدة ثم يُغلق نهائيًا.
import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { z } from 'zod';
import { Lock, UserPlus } from 'lucide-react';
import { callFunction } from '@/lib/api';
import { setupSchema } from '@/lib/validation';
import { toArabicError } from '@/lib/errors';
import { useAuth } from '@/auth/AuthProvider';
import { Button, Field, Input, Select, Spinner } from '@/components/ui/ui';

type F = z.input<typeof setupSchema>;

export default function SetupPage() {
  const { setSessionTokens, session } = useAuth();
  const nav = useNavigate();
  const status = useQuery({ queryKey: ['setup-status'], queryFn: () => callFunction<{ completed: boolean }>('bootstrap-admin', undefined, { method: 'GET', auth: false }) });
  const [error, setError] = useState<string | null>(null);
  const form = useForm<F>({ resolver: zodResolver(setupSchema), defaultValues: { job_title: 'مديرة المدرسة' } });
  const e = form.formState.errors;
  if (session) return <Navigate to="/" replace />;

  async function submit(v: F) {
    setError(null);
    try {
      const p = setupSchema.parse(v);
      const r = await callFunction<{ session: { access_token: string; refresh_token: string } | null }>('bootstrap-admin',
        { full_name: p.full_name, national_id: p.national_id, job_title: p.job_title, school_name: p.school_name, password: p.password }, { auth: false });
      if (r.session) { await setSessionTokens(r.session); nav('/', { replace: true }); } else nav('/login', { replace: true });
    } catch (err) { setError(toArabicError(err)); }
  }

  return (
    <div className="grid min-h-dvh place-items-center bg-gradient-to-br from-brand-900 to-brand-950 p-4">
      <main className="w-full max-w-lg rounded-3xl bg-white p-6 shadow-2xl sm:p-8">
        <img src="/logo.svg" alt="" className="mx-auto size-14 rounded-2xl" />
        <h1 className="mt-3 text-center text-xl font-extrabold text-brand-900">تسجيل مسؤولة المنصة</h1>
        <p className="mt-1 text-center text-sm text-stone-600">أول دخول للمنصة. بعد التسجيل تُغلق هذه الصفحة، وتضيفين باقي المستخدمات برموز تفعيل.</p>
        {status.isLoading ? <Spinner /> : status.data?.completed ? (
          <div className="mt-6 text-center">
            <Lock className="mx-auto size-10 text-stone-400" />
            <p className="mt-3 font-semibold text-stone-700">تم تسجيل مسؤولة المنصة مسبقًا.</p>
            <Link to="/login" className="mt-4 inline-block rounded-xl bg-brand-700 px-5 py-2.5 text-sm font-semibold text-white">تسجيل الدخول</Link>
          </div>
        ) : (
          <form onSubmit={form.handleSubmit(submit)} className="mt-6 space-y-4" noValidate>
            {(status.isError || error) && <p role="alert" className="rounded-xl bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-800">{error ?? toArabicError(status.error)}</p>}
            <Field label="اسم المدرسة" error={e.school_name?.message} required>{(p) => <Input {...p} {...form.register('school_name')} />}</Field>
            <Field label="الاسم الكامل" error={e.full_name?.message} required>{(p) => <Input {...p} autoComplete="name" {...form.register('full_name')} />}</Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="رقم الهوية" error={e.national_id?.message} required>{(p) => <Input {...p} inputMode="numeric" dir="ltr" maxLength={10} autoComplete="username" {...form.register('national_id')} />}</Field>
              <Field label="الصفة" required>{(p) => <Select {...p} {...form.register('job_title')}><option>مديرة المدرسة</option><option>رائدة النشاط</option></Select>}</Field>
              <Field label="كلمة المرور" hint="8 أحرف على الأقل، حروف وأرقام" error={e.password?.message} required>{(p) => <Input {...p} type="password" dir="ltr" autoComplete="new-password" {...form.register('password')} />}</Field>
              <Field label="تأكيد كلمة المرور" error={e.confirm?.message} required>{(p) => <Input {...p} type="password" dir="ltr" autoComplete="new-password" {...form.register('confirm')} />}</Field>
            </div>
            <Button type="submit" size="lg" icon={UserPlus} className="w-full" loading={form.formState.isSubmitting}>تسجيل والدخول</Button>
          </form>
        )}
      </main>
    </div>
  );
}
