// الرابط الشخصي للمعلمة: /t#CODE — الرمز في جزء # فلا يصل لسجلات الخوادم، ويُحذف من الشريط فور قراءته
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { callFunction } from '@/lib/api';
import { useAuth } from '@/auth/AuthProvider';
import { toArabicError } from '@/lib/errors';
import { Spinner } from '@/components/ui/ui';

export default function CodeLoginPage() {
  const { setSessionTokens } = useAuth();
  const nav = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const code = decodeURIComponent(window.location.hash.replace(/^#/, ''));
    window.history.replaceState(null, '', '/t');
    if (!code) { setError('الرابط غير مكتمل. اطلبي رابطًا جديدًا من إدارة المدرسة'); return; }
    callFunction<{ session: { access_token: string; refresh_token: string } }>('code-login', { code }, { auth: false })
      .then((r) => setSessionTokens(r.session))
      .then(() => nav('/my-tasks', { replace: true }))
      .catch((e) => setError(toArabicError(e)));
  }, [nav, setSessionTokens]);

  return (
    <div className="grid min-h-dvh place-items-center bg-sand-50 p-6">
      <div className="w-full max-w-sm rounded-3xl bg-white p-8 text-center shadow ring-1 ring-stone-200">
        <img src="/logo.svg" alt="" className="mx-auto size-14 rounded-2xl" />
        {error ? (
          <>
            <p role="alert" className="mt-4 text-sm font-semibold text-rose-800">{error}</p>
            <Link to="/login" className="mt-4 inline-block rounded-xl bg-brand-700 px-4 py-2 text-sm font-semibold text-white">الدخول برمز يدويًا</Link>
          </>
        ) : <Spinner label="جارٍ التحقق من رابطك الخاص…" />}
      </div>
    </div>
  );
}
