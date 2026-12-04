// الهيكل العام: شريط جانبي قابل للطي + رأس الصفحة (المدرسة، العام والفصل، المستخدمة، التنبيهات)
import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { Menu, PanelRightClose, PanelRightOpen, LogOut, X } from 'lucide-react';
import { useAuth } from '@/auth/AuthProvider';
import { visibleNav } from './nav';
import { useCurrentTerm, useSettings } from '@/hooks/useLookups';
import { ROLE_LABELS } from '@/lib/constants';
import { cx } from '@/components/ui/ui';
import { NotificationsMenu } from './NotificationsMenu';
import { ChangePassword } from './ChangePassword';
import { formatHijri, weekdayName, formatGregorian } from '@/lib/dates';

const PREF_KEY = 'sap-sidebar-collapsed';

export function AppLayout() {
  const { profile, can, signOut } = useAuth();
  const settings = useSettings();
  const term = useCurrentTerm();
  const loc = useLocation();
  const [collapsed, setCollapsed] = useState(() => { try { return localStorage.getItem(PREF_KEY) === '1'; } catch { return false; } });
  const [mobileOpen, setMobileOpen] = useState(false);
  useEffect(() => { setMobileOpen(false); }, [loc.pathname]);
  useEffect(() => { try { localStorage.setItem(PREF_KEY, collapsed ? '1' : '0'); } catch { /* تفضيل واجهة */ } }, [collapsed]);
  if (!profile) return null;
  const items = visibleNav(profile.role, can);
  const today = new Date();

  const nav = (
    <nav aria-label="القائمة الرئيسية" className="flex-1 overflow-y-auto px-2 py-3">
      <ul className="space-y-0.5">
        {items.map((n) => (
          <li key={n.to}>
            <NavLink to={n.to} end={n.to === '/'} title={collapsed ? n.label : undefined}
              className={({ isActive }) => cx('flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-400',
                isActive ? 'bg-white/15 text-white shadow-inner' : 'text-brand-100 hover:bg-white/10 hover:text-white', collapsed && 'lg:justify-center lg:px-2')}>
              <n.icon className="size-[18px] shrink-0" aria-hidden />
              <span className={cx('truncate', collapsed && 'lg:sr-only')}>{n.label}</span>
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );

  const brand = (
    <div className={cx('flex items-center gap-3 border-b border-white/10 px-4 py-4', collapsed && 'lg:justify-center lg:px-2')}>
      <img src="/logo.svg" alt="" className="size-10 rounded-xl" />
      <div className={cx('min-w-0', collapsed && 'lg:hidden')}>
        <p className="truncate text-sm font-extrabold text-white">{settings.data?.platform_name ?? 'منصة النشاط'}</p>
        <p className="truncate text-xs text-gold-200">{settings.data?.school_name}</p>
      </div>
    </div>
  );

  return (
    <div className="min-h-dvh bg-sand-50">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:right-2 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2">تخطي إلى المحتوى</a>
      {/* الشريط الجانبي — الحاسوب */}
      <aside className={cx('fixed inset-y-0 right-0 z-30 hidden flex-col bg-gradient-to-b from-brand-800 to-brand-950 transition-[width] lg:flex print:hidden', collapsed ? 'w-[76px]' : 'w-72')}>
        {brand}
        {nav}
        <button type="button" onClick={() => setCollapsed((c) => !c)} aria-label={collapsed ? 'توسيع القائمة' : 'طي القائمة'}
          className="m-2 flex items-center justify-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-brand-100 hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-400">
          {collapsed ? <PanelRightOpen className="size-4" /> : <><PanelRightClose className="size-4" /> طي القائمة</>}
        </button>
      </aside>
      {/* الشريط الجانبي — الجوال */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden print:hidden">
          <div className="absolute inset-0 bg-stone-900/50" onClick={() => setMobileOpen(false)} aria-hidden />
          <aside className="absolute inset-y-0 right-0 flex w-72 max-w-[85vw] flex-col bg-gradient-to-b from-brand-800 to-brand-950" aria-label="القائمة">
            <button type="button" onClick={() => setMobileOpen(false)} aria-label="إغلاق القائمة" className="absolute left-3 top-4 rounded-lg p-1 text-white/80 hover:bg-white/10"><X className="size-5" /></button>
            {brand}
            {nav}
          </aside>
        </div>
      )}

      <div className={cx('transition-[padding]', collapsed ? 'lg:pr-[76px]' : 'lg:pr-72', 'print:!pr-0')}>
        <header className="sticky top-0 z-20 border-b border-stone-200/80 bg-white/90 backdrop-blur print:hidden">
          <div className="flex items-center gap-3 px-4 py-3 sm:px-6">
            <button type="button" className="rounded-lg p-2 text-brand-800 hover:bg-brand-50 lg:hidden" onClick={() => setMobileOpen(true)} aria-label="فتح القائمة"><Menu className="size-5" /></button>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold text-brand-900">{settings.data?.school_name ?? '…'}</p>
              <p className="truncate text-xs text-stone-500">
                {term ? `العام ${term.year_label} — ${term.term_label}` : 'لم يُحدد الفصل الدراسي'}
                <span className="hidden sm:inline"> • {weekdayName(today)} {formatHijri(today)} — {formatGregorian(today)}</span>
              </p>
            </div>
            <NotificationsMenu />
            <ChangePassword />
            <div className="hidden text-end sm:block">
              <p className="text-sm font-bold text-stone-800">{profile.full_name}</p>
              <p className="text-xs text-gold-700">{ROLE_LABELS[profile.role]}</p>
            </div>
            <button type="button" onClick={() => signOut()} className="rounded-lg p-2 text-stone-500 hover:bg-rose-50 hover:text-rose-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500" aria-label="تسجيل الخروج" title="تسجيل الخروج">
              <LogOut className="size-5" />
            </button>
          </div>
        </header>
        <main id="main" className="mx-auto max-w-[1400px] px-4 py-5 sm:px-6 sm:py-6 print:p-0">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
