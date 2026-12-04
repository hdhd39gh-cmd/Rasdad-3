// مركز التنبيهات: عدد غير المقروء، تعليم كمقروء، الانتقال للرابط المرتبط
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, CheckCheck } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { unwrap } from '@/lib/errors';
import type { NotificationRow } from '@/lib/types';
import { formatDateTime } from '@/lib/dates';
import { safeInternalPath } from '@/lib/sanitize';
import { useAuth } from '@/auth/AuthProvider';
import { cx } from '@/components/ui/ui';

export function NotificationsMenu() {
  const { profile } = useAuth();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const nav = useNavigate();
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ['notifications', profile?.id],
    queryFn: async () => unwrap(await supabase.from('notifications').select('id, kind, title, body, link, is_read, created_at')
      .order('created_at', { ascending: false }).limit(30)) as NotificationRow[],
    refetchInterval: 60_000,
    enabled: !!profile,
  });
  const markRead = useMutation({
    mutationFn: async (id: string) => unwrap(await supabase.from('notifications').update({ is_read: true }).eq('id', id)),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }),
  });
  const markAll = useMutation({
    mutationFn: async () => unwrap(await supabase.rpc('mark_all_notifications_read')),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }),
  });
  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDoc); document.removeEventListener('keydown', onKey); };
  }, [open]);
  const unread = q.data?.filter((n) => !n.is_read).length ?? 0;

  return (
    <div ref={ref} className="relative">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="true"
        aria-label={`التنبيهات${unread ? ` (${unread} غير مقروءة)` : ''}`}
        className="relative rounded-lg p-2 text-brand-800 hover:bg-brand-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500">
        <Bell className="size-5" />
        {unread > 0 && <span className="absolute -top-0.5 -left-0.5 grid min-w-5 place-items-center rounded-full bg-wine-600 px-1 text-[10px] font-bold text-white">{unread > 9 ? '9+' : unread}</span>}
      </button>
      {open && (
        <div className="absolute left-0 top-12 z-50 w-[min(92vw,380px)] overflow-hidden rounded-2xl bg-white shadow-xl ring-1 ring-stone-200">
          <div className="flex items-center justify-between border-b border-stone-100 px-4 py-3">
            <p className="font-bold text-brand-900">التنبيهات</p>
            {unread > 0 && <button type="button" onClick={() => markAll.mutate()} className="flex items-center gap-1 text-xs font-semibold text-brand-700 hover:underline"><CheckCheck className="size-4" /> تعليم الكل كمقروء</button>}
          </div>
          <ul className="max-h-[60vh] overflow-y-auto">
            {!q.data?.length && <li className="px-4 py-8 text-center text-sm text-stone-500">لا توجد تنبيهات</li>}
            {q.data?.map((n) => (
              <li key={n.id}>
                <button type="button" className={cx('block w-full px-4 py-3 text-start hover:bg-sand-50', !n.is_read && 'bg-brand-50/60')}
                  onClick={() => { if (!n.is_read) markRead.mutate(n.id); const p = safeInternalPath(n.link); if (p) { nav(p); setOpen(false); } }}>
                  <p className="flex items-center gap-2 text-sm font-bold text-stone-800">{!n.is_read && <span className="size-2 rounded-full bg-wine-600" aria-label="غير مقروء" />}{n.title}</p>
                  {n.body && <p className="mt-0.5 line-clamp-2 text-xs text-stone-600">{n.body}</p>}
                  <p className="mt-1 text-[11px] text-stone-400">{formatDateTime(n.created_at)}</p>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
