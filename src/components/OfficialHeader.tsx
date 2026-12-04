// ترويسة رسمية للمستندات المطبوعة: شعار الوزارة وشعار المدرسة والإدارة والعام والفصل
import { useSettings, useCurrentTerm } from '@/hooks/useLookups';
import { SignedImage } from './ui/SignedImage';

export function OfficialHeader({ title, subtitle }: { title: string; subtitle?: string }) {
  const s = useSettings().data;
  const term = useCurrentTerm();
  return (
    <header data-pdf-block className="official-doc border-b-2 border-brand-700 pb-3">
      <div className="flex items-center justify-between gap-4">
        <div className="text-xs leading-6 text-stone-700">
          <p className="font-bold">المملكة العربية السعودية</p>
          <p>وزارة التعليم</p>
          <p>{s?.education_admin}</p>
          <p className="font-bold text-brand-800">{s?.school_name}</p>
        </div>
        <div className="flex items-center gap-3">
          {s?.ministry_logo_path ? <SignedImage bucket="school-branding" path={s.ministry_logo_path} alt="شعار وزارة التعليم" className="h-16 w-auto object-contain" /> : null}
          {s?.school_logo_path ? <SignedImage bucket="school-branding" path={s.school_logo_path} alt="شعار المدرسة" className="h-16 w-auto object-contain" /> : <img src="/logo.svg" alt="" className="h-14" />}
        </div>
        <div className="text-xs leading-6 text-stone-700 text-end">
          <p>العام الدراسي: {term?.year_label ?? '—'}</p>
          <p>{term?.term_label ?? ''}</p>
        </div>
      </div>
      <h1 className="mt-3 text-center text-lg font-extrabold text-brand-900">{title}</h1>
      {subtitle && <p className="text-center text-sm text-stone-600">{subtitle}</p>}
    </header>
  );
}
