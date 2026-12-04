import { Link } from 'react-router-dom';
import { Compass } from 'lucide-react';
import { EmptyState } from '@/components/ui/ui';

export default function NotFoundPage() {
  return <EmptyState icon={Compass} title="الصفحة غير موجودة" description="ربما تم نقل الصفحة أو أن الرابط غير صحيح."
    action={<Link to="/" className="rounded-xl bg-brand-700 px-4 py-2 text-sm font-semibold text-white">العودة للرئيسية</Link>} />;
}
