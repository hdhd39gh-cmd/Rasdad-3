// بوابة الدخول: «تسجيل الدخول» برقم الهوية وكلمة المرور، و«تفعيل الحساب» برقم الهوية ورمز التفعيل
// أول مرة (قبل تسجيل مسؤولة المنصة) تُحوَّل الصفحة تلقائيًا إلى صفحة التسجيل الأول.
import { useEffect, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { KeyRound, LogIn, ShieldCheck } from 'lucide-react';
import { z } from 'zod';
import { useAuth } from '@/auth/AuthProvider';
import { callFunction } from '@/lib/api';
import { supabase } from '@/lib/supabase';
import { loginSchema, activateSchema } from '@/lib/validation';
import { toArabicError } from '@/lib/errors';
import { Button, Field, Input, Spinner, Tabs } from '@/components/ui/ui';

type Session = { session: { access_token: string; refresh_token: string } };
type Tab = 'login' | 'activate';

export default function LoginPage() {
  const { session, profile, setSessionTokens, signOutReason } = useAuth();
  const loc = useLocation() as { state?: { from?: string }; hash: string };
  const [tab, setTab] = useState<Tab>(loc.hash === '#activate' ? 'activate' : 'login');
  const [error, setError] = useState<string | null>(null);
  const branding = useQuery({
    queryKey: ['public-branding'],
    queryFn: async () => (await supabase.rpc('public_branding')).data as { platform_name: string; school_name: string; education_admin: string; setup_completed: boolean } | null,
    staleTime: 60_000,
  });
  const login = useForm<z.input<typeof loginSchema>>({ resolver: zodResolver(loginSchema) });
  const act = useForm<z.input<typeof activateSchema>>({ resolver: zodResolver(activateSchema) });
  useEffect(() => setError(null), [tab]);

  if (session && profile) return <Navigate to={loc.state?.from ?? (profile.role === 'teacher' ? '/my-tasks' : '/')} replace />;
  if (branding.isLoading) return <Spinner className="min-h-dvh" />;
  if (branding.data && !branding.data.setup_completed) return <Navigate to="/setup" replace />;

  // بعد الجلسة يعيد المكوّن التوجيه حسب الدور (المعلمة إلى «مهامي وبرامجي»)
  const done = async (r: Session) => { await setSessionTokens(r.session); };
  async function onLogin(v: z.input<typeof loginSchema>) {
    setError(null);
    try { await done(await callFunction<Session>('password-login', loginSchema.parse(v), { auth: false })); } catch (e) { setError(toArabicError(e)); }
  }
  async function onActivate(v: z.input<typeof activateSchema>) {
    setError(null);
    try {
      const p = activateSchema.parse(v);
      await done(await callFunction<Session>('activate', { national_id: p.national_id, code: p.code, password: p.password }, { auth: false }));
    } catch (e) { setError(toArabicError(e)); }
  }
  const le = login.formState.errors;
  const ae = act.formState.errors;

  return (
    <div className="min-h-dvh bg-gradient-to-br from-brand-900 via-brand-800 to-brand-950">
      <div className="mx-auto grid min-h-dvh max-w-6xl items-center gap-8 px-4 py-10 lg:grid-cols-2">
        <section className="hidden text-white lg:block">
          <img src="/logo.svg" alt="" className="size-20 rounded-2xl shadow-lg" />
          <h1 className="mt-6 text-4xl font-extrabold leading-tight">{branding.data?.platform_name ?? 'منصة إدارة النشاط المدرسي'}</h1>
          <p className="mt-2 text-lg text-gold-200">{branding.data?.school_name}</p>
          <ul className="mt-8 space-y-3 text-brand-100">
            {['خطط وبرامج النشاط في مكان واحد', 'إسناد البرامج للمعلمات ومتابعة التنفيذ', 'تقارير من الجوال مع الصور والشواهد', 'مراجعة واعتماد إلكتروني بالتوقيع والختم', 'مؤشرات التقويم الخارجي وقياس الأثر'].map((t) => (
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
          <h2 className="mb-4 text-lg font-bold text-stone-800">{tab === 'login' ? 'تسجيل الدخول' : 'تفعيل الحساب'}</h2>
          {signOutReason && <p role="status" className="mb-4 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900 ring-1 ring-amber-200">{signOutReason}</p>}
          <Tabs tabs={[{ key: 'login', label: 'تسجيل الدخول' }, { key: 'activate', label: 'تفعيل الحساب' }]} value={tab} onChange={setTab} />
          {error && <p role="alert" className="mb-4 rounded-xl bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-800 ring-1 ring-rose-200">{error}</p>}
          {tab === 'login' ? (
            <form onSubmit={login.handleSubmit(onLogin)} className="space-y-4" noValidate>
              <Field label="رقم الهوية" error={le.national_id?.message} required>
                {(p) => <Input {...p} inputMode="numeric" autoComplete="username" dir="ltr" maxLength={10} className="text-center tracking-widest" {...login.register('national_id')} />}
              </Field>
              <Field label="كلمة المرور" error={le.password?.message} required>
                {(p) => <Input {...p} type="password" autoComplete="current-password" dir="ltr" {...login.register('password')} />}
              </Field>
              <Button type="submit" className="w-full" size="lg" icon={LogIn} loading={login.formState.isSubmitting}>دخول</Button>
              <p className="text-center text-xs text-stone-500">أول مرة أو نسيتِ كلمة المرور؟ اطلبي رمز تفعيل من إدارة المدرسة ثم اختاري «تفعيل الحساب».</p>
            </form>
          ) : (
            <form onSubmit={act.handleSubmit(onActivate)} className="space-y-4" noValidate>
              <Field label="رقم الهوية" error={ae.national_id?.message} required>
                {(p) => <Input {...p} inputMode="numeric" autoComplete="username" dir="ltr" maxLength={10} className="text-center tracking-widest" {...act.register('national_id')} />}
              </Field>
              <Field label="رمز التفعيل" hint="الرمز الذي أعطتك إياه إدارة المدرسة، مثل: ABCD-EFGH" error={ae.code?.message} required>
                {(p) => <Input {...p} dir="ltr" autoComplete="one-time-code" autoCapitalize="characters" spellCheck={false} className="text-center text-lg tracking-widest" {...act.register('code')} />}
              </Field>
              <Field label="كلمة المرور الجديدة" hint="8 أحرف على الأقل وتحتوي حرفًا ورقمًا" error={ae.password?.message} required>
                {(p) => <Input {...p} type="password" autoComplete="new-password" dir="ltr" {...act.register('password')} />}
              </Field>
              <Field label="تأكيد كلمة المرور" error={ae.confirm?.message} required>
                {(p) => <Input {...p} type="password" autoComplete="new-password" dir="ltr" {...act.register('confirm')} />}
              </Field>
              <Button type="submit" className="w-full" size="lg" icon={KeyRound} loading={act.formState.isSubmitting}>تفعيل والدخول</Button>
            </form>
          )}
        </main>
      </div>
    </div>
  );
}
