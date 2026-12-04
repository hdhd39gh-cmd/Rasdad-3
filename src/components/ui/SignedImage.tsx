import { ImageOff } from 'lucide-react';
import { useSignedUrl, type Bucket } from '@/lib/storage';
import { cx, Skeleton } from './ui';

/** صورة من مساحة خاصة عبر رابط موقع قصير العمر، مع تحميل كسول */
export function SignedImage({ bucket, path, alt, className, onClick }: { bucket: Bucket; path: string | null | undefined; alt: string; className?: string; onClick?: () => void }) {
  const { data, isLoading, isError } = useSignedUrl(bucket, path);
  if (!path) return null;
  if (isLoading) return <Skeleton className={cx('aspect-[4/3]', className)} />;
  if (isError || !data) return <div className={cx('grid place-items-center bg-stone-100 text-stone-400', className)}><ImageOff className="size-6" aria-label="تعذر تحميل الصورة" /></div>;
  const img = <img src={data} alt={alt} loading="lazy" decoding="async" className={cx('object-cover', className)} referrerPolicy="no-referrer" />;
  return onClick ? <button type="button" onClick={onClick} className="block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 rounded-xl overflow-hidden" aria-label={`عرض ${alt}`}>{img}</button> : img;
}
