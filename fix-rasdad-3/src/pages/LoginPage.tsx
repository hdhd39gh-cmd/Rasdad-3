// صفحة الدخول: الإدارة بالبريد وكلمة المرور، والمعلمة برمز الدخول — كلاهما عبر الخادم مع القفل التدريجي
import { useEffect, useState } from 'react';
import { Navigate, useLocation, useNavigate, Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { KeyRound, Mail, ShieldCheck } from 'lucide-react';
import { z } from 'zod';
import { useAuth } from '@/auth/AuthProvider';
import { callFunction } from '@/lib/api';
import { supabase } from '@/lib/supabase';
import { loginSchema, codeSchema } from '@/lib/validation';
import { toArabicError } from '@/lib/errors';
import { Button, Field, Input, Tabs } from '@/components/ui/ui';

type Session = { session: { access_token: string; refresh_token: string } };

export default function LoginPage() {
  const { session, profile, setSessionTokens, signOutReason } = useAuth();
  const [tab, setTab] = useState<'staff' | 'code'>('staff');
  const [error, setError] = useState<string | null>(null);
  const nav = useNavigate();
  const loc = useLocation() as { state?: { from?: string } };
  const branding = useQuery({
    queryKey: ['public-branding'],
    queryFn: async () => (await supabase.rpc('public_branding')).data as { platform_name: string; school_name: string; education_admin: string; setup_completed: boolean } | null,
    staleTime: 10 * 60_000,
  });
  const staff = useForm<z.infer<typeof loginSchema>>({ resolver: zodResolver(loginSchema) });
  const code = useForm<z.input<typeof codeSchema>>({ resolver: zodResolver(codeSchema) });
  useEffect(() => setError(null), [tab]);

  if (session && profile) return <Navigate to={loc.state?.from ?? (profile.role === 'teacher' ? '/my-tasks' : '/')} replace />;

  async function onStaff(v: z.infer<typeof loginSchema>) {
    setError(null);
    try {
      const r = await callFunction<Session>('password-login', v, { auth: false });
      await setSessionTokens(r.session);
      nav(loc.state?.from ?? '/', { replace: true });
    } catch (e) { setError(toArabicError(e)); }
  }
  async function onCode(v: z.input<typeof codeSchema>) {
    setError(null);
    try {
      const r = await callFunction<Session>('code-login', { code: v.code }, { auth: false });
      await setSessionTokens(r.session);
      nav('/my-tasks', { replace: true });
    } catch (e) { setError(toArabicError(e)); }
  }

  return (
    <div className="min-h-dvh bg-gradient-to-br from-brand-900 via-brand-800 to-brand-950">
      <div className="mx-auto grid min-h-dvh max-w-6xl items-center gap-8 px-4 py-10 lg:grid-cols-2">
        <section className="hidden text-white lg:block">
          <img src="/logo.svg" alt="" className="size-20 rounded-2xl shadow-lg" />
          <h1 className="mt-6 text-4xl font-extrabold leading-tight">{branding.data?.platform_name ?? 'منصة إدارة النشاط المدرسي'}</h1>
          <p className="mt-2 text-lg text-gold-200">{branding.data?.school_name}</p>
          <ul className="mt-8 space-y-3 text-brand-100">
            {['خطط وبرامج النشاط في مكان واحد', 'إسناد البرامج للمعلمات ورابط خاص لكل معلمة', 'تقارير من الجوال مع الصور والشواهد', 'مراجعة واعتماد إلكتروني بالتوقيع والختم', 'مؤشرات التقويم الخارجي وقياس الأثر'].map((t) => (
              <li key={t} className="flex items-center gap-2"><ShieldCheck className="size-5 text-gold-400" aria-hidden />{t}</li>
            ))}
          </ul>
        </section>
        <main className="mx-auto w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl sm:p-8">
          <div className="mb-6 text-center lg:hidden">
            <img src="/logo.svg" alt="" className="mx-auto size-16 rounded-2xl" />
            <h1 className="mt-3 text-xl font-extrabold text-brand-900">{branding.data?.platform_name ?? 'منصة إدارة النشاط المدرسي'}</h1>
            <p className="text-sm text-gold-700">{branding.data?.school_name}</p>
          </div>
          <h2 className="mb-4 text-lg font-bold text-stone-800">تسجيل الدخول</h2>
          {signOutReason && <p role="status" className="mb-4 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900 ring-1 ring-amber-200">{signOutReason}</p>}
          <Tabs tabs={[{ key: 'staff', label: 'الإدارة والمشرفات' }, { key: 'code', label: 'دخول المعلمة برمز' }]} value={tab} onChange={setTab} />
          {error && <p role="alert" className="mb-4 rounded-xl bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-800 ring-1 ring-rose-200">{error}</p>}
          {tab === 'staff' ? (
            <form onSubmit={staff.handleSubmit(onStaff)} className="space-y-4" noValidate>
              <Field label="البريد الإلكتروني" error={staff.formState.errors.email?.message} required>
                {(p) => <Input {...p} type="email" autoComplete="username" dir="ltr" inputMode="email" {...staff.register('email')} />}
              </Field>
              <Field label="كلمة المرور" error={staff.formState.errors.password?.message} required>
                {(p) => <Input {...p} type="password" autoComplete="current-password" dir="ltr" {...staff.register('password')} />}
              </Field>
              <Button type="submit" className="w-full" size="lg" icon={Mail} loading={staff.formState.isSubmitting}>دخول</Button>
            </form>
          ) : (
            <form onSubmit={code.handleSubmit(onCode)} className="space-y-4" noValidate>
              <Field label="رمز الدخول" hint="الرمز الذي أرسلته لكِ إدارة المدرسة، مثل: ABCD-EFGH-JKMN" error={code.formState.errors.code?.message} required>
                {(p) => <Input {...p} dir="ltr" autoComplete="one-time-code" autoCapitalize="characters" spellCheck={false} className="text-center text-lg tracking-widest" {...code.register('code')} />}
              </Field>
              <Button type="submit" className="w-full" size="lg" icon={KeyRound} loading={code.formState.isSubmitting}>دخول برمز</Button>
            </form>
          )}
          {branding.data && !branding.data.setup_completed && (
            <p className="mt-6 text-center text-sm"><Link className="font-semibold text-brand-700 underline" to="/setup">إعداد المنصة لأول مرة</Link></p>
          )}
        </main>
      </div>
    </div>
  );
}
