import { WifiOff } from 'lucide-react';
import { useOnline } from '@/hooks/useOnline';

/** شريط تنبيه عند انقطاع الإنترنت؛ الطلبات تُعاد تلقائيًا عند عودة الاتصال */
export function NetworkBanner() {
  const online = useOnline();
  if (online) return null;
  return (
    <div role="alert" className="sticky top-0 z-40 flex items-center justify-center gap-2 bg-amber-500 px-4 py-2 text-sm font-semibold text-amber-950 print:hidden">
      <WifiOff className="size-4" aria-hidden /> لا يوجد اتصال بالإنترنت — سيتم حفظ عملك عند عودة الاتصال، لا تغلقي الصفحة
    </div>
  );
}
