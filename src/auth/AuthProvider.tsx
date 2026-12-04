// إدارة الجلسة والملف الشخصي والصلاحيات وانتهاء الجلسة التلقائي بعد عدم النشاط
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import type { Profile } from '@/lib/types';
import { logError } from '@/lib/errors';

interface AuthState {
  session: Session | null;
  profile: Profile | null;
  permissions: Set<string>;
  loading: boolean;
  can: (perm: string) => boolean;
  signOut: (reason?: string) => Promise<void>;
  setSessionTokens: (t: { access_token: string; refresh_token: string }) => Promise<void>;
  refreshProfile: () => Promise<void>;
  signOutReason: string | null;
  /** خروج يدوي: لا نعيد المستخدمة التالية لصفحة السابقة */
  manualSignOut: boolean;
}

const AuthContext = createContext<AuthState | null>(null);
const ACTIVITY_KEY = 'sap-last-activity';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [permissions, setPermissions] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [timeoutMin, setTimeoutMin] = useState(240);
  const [signOutReason, setSignOutReason] = useState<string | null>(null);
  const [manualSignOut, setManualSignOut] = useState(false);
  const qc = useQueryClient();
  const loadedFor = useRef<string | null>(null);

  const loadProfile = useCallback(async (uid: string) => {
    const { data: p, error } = await supabase.from('profiles').select('*').eq('id', uid).maybeSingle();
    if (error || !p || !p.is_active) {
      if (error) logError('profile', error);
      setProfile(null);
      setPermissions(new Set());
      await supabase.auth.signOut();
      setSignOutReason(p && !p.is_active ? 'الحساب معطل. تواصلي مع إدارة المدرسة' : 'تعذر تحميل بيانات الحساب');
      return;
    }
    const [{ data: perms }, { data: s }] = await Promise.all([
      supabase.from('role_permissions').select('permission_key').eq('role_key', p.role),
      supabase.from('school_settings').select('session_timeout_minutes').eq('id', 1).maybeSingle(),
    ]);
    setProfile(p as Profile);
    setPermissions(new Set((perms ?? []).map((x) => x.permission_key)));
    if (s?.session_timeout_minutes) setTimeoutMin(s.session_timeout_minutes);
    // توليد تنبيهات قرب المواعيد والتأخر (idempotent)
    supabase.rpc('refresh_due_notifications').then(({ error: e }) => e && logError('due-notifications', e));
  }, []);

  useEffect(() => {
    let mounted = true;
    supabase.auth.getSession().then(async ({ data }) => {
      if (!mounted) return;
      setSession(data.session);
      if (data.session) {
        loadedFor.current = data.session.user.id;
        await loadProfile(data.session.user.id);
      }
      setLoading(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s);
      if (!s) {
        loadedFor.current = null;
        setProfile(null);
        setPermissions(new Set());
        qc.clear();
      } else if (loadedFor.current !== s.user.id) {
        loadedFor.current = s.user.id;
        setLoading(true);
        loadProfile(s.user.id).finally(() => setLoading(false));
      }
    });
    return () => { mounted = false; sub.subscription.unsubscribe(); };
  }, [loadProfile, qc]);

  const signOut = useCallback(async (reason?: string) => {
    setSignOutReason(reason ?? null);
    setManualSignOut(!reason);
    await supabase.auth.signOut().catch(() => undefined);
    qc.clear();
  }, [qc]);

  // انتهاء الجلسة بعد مدة عدم نشاط محددة في الإعدادات
  useEffect(() => {
    if (!session) return;
    const touch = () => { try { localStorage.setItem(ACTIVITY_KEY, String(Date.now())); } catch { /* تفضيل غير حساس */ } };
    touch();
    const events = ['pointerdown', 'keydown', 'scroll', 'touchstart'];
    events.forEach((e) => window.addEventListener(e, touch, { passive: true }));
    const timer = window.setInterval(() => {
      let last = Date.now();
      try { last = Number(localStorage.getItem(ACTIVITY_KEY) ?? Date.now()); } catch { /* ignore */ }
      if (Date.now() - last > timeoutMin * 60_000) signOut('انتهت الجلسة بسبب عدم النشاط، سجلي الدخول مجددًا');
    }, 30_000);
    return () => { events.forEach((e) => window.removeEventListener(e, touch)); window.clearInterval(timer); };
  }, [session, timeoutMin, signOut]);

  const setSessionTokens = useCallback(async (t: { access_token: string; refresh_token: string }) => {
    setSignOutReason(null);
    setManualSignOut(false);
    const { error } = await supabase.auth.setSession(t);
    if (error) throw error;
  }, []);

  const value = useMemo<AuthState>(() => ({
    session, profile, permissions, loading, signOutReason, manualSignOut,
    can: (perm) => permissions.has(perm),
    signOut, setSessionTokens,
    refreshProfile: async () => { if (session) await loadProfile(session.user.id); },
  }), [session, profile, permissions, loading, signOut, setSessionTokens, loadProfile, signOutReason, manualSignOut]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth خارج AuthProvider');
  return ctx;
}
