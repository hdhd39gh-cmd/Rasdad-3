// التقرير الرسمي A4: الترويسة، المحتوى، شبكة الصور، التوقيعات، الختم، رقم النسخة، QR للتحقق — معاينة وطباعة وتنزيل PDF
import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { ArrowRight, FileDown, Printer } from 'lucide-react';
import { useAuth } from '@/auth/AuthProvider';
import { useReportBundle } from '@/hooks/useReportBundle';
import { useAttachments } from '@/components/AttachmentsEditor';
import { ReportContent } from '@/components/ReportContent';
import { OfficialHeader } from '@/components/OfficialHeader';
import { QrCode } from '@/components/ui/QrCode';
import { Button, ErrorState, Spinner } from '@/components/ui/ui';
import { useToast } from '@/components/ui/Toast';
import { useFields, useSettings } from '@/hooks/useLookups';
import { toDataUrl } from '@/lib/storage';
import { exportElementToPdf, printPage } from '@/lib/pdf';
import { formatBoth, formatDateTime } from '@/lib/dates';
import { toArabicError } from '@/lib/errors';

export default function OfficialReportPage() {
  const { id = '' } = useParams();
  const { permissions } = useAuth();
  const toast = useToast();
  const settings = useSettings();
  const fields = useFields(true);
  const { report, program, approvals } = useReportBundle(id);
  const attachments = useAttachments(id);
  const ref = useRef<HTMLDivElement>(null);
  const [images, setImages] = useState<{ id: string; src: string; caption: string | null }[] | null>(null);
  const [sigs, setSigs] = useState<Record<string, string | null>>({});
  const [busy, setBusy] = useState(false);

  const approved = report.data && ['approved', 'archived'].includes(report.data.status);
  const isStaff = permissions.has('reports.review') || permissions.has('reports.approve_final') || permissions.has('reports.supervise');

  // تضمين الصور والتوقيعات كـ Data URL حتى تظهر في PDF دون مشاكل CORS
  useEffect(() => {
    if (!attachments.data) return;
    let alive = true;
    const imgs = attachments.data.filter((a) => a.kind === 'image' && a.storage_path).slice(0, 12);
    Promise.all(imgs.map(async (a) => ({ id: a.id, src: (await toDataUrl('report-evidence', a.storage_path!)) ?? '', caption: a.caption })))
      .then((r) => alive && setImages(r.filter((x) => x.src)));
    return () => { alive = false; };
  }, [attachments.data]);
  useEffect(() => {
    if (!approvals.data) return;
    let alive = true;
    const act = approvals.data.filter((a) => a.status === 'active');
    const paths: Record<string, string | null> = {};
    act.forEach((a) => {
      if (a.signature_path) paths[`sig-${a.level}`] = a.signature_path;
      if (a.level === 'principal' && a.stamp_path) paths.stamp = a.stamp_path;
    });
    Promise.all(Object.entries(paths).map(async ([k, p]) => [k, p ? await toDataUrl('signatures-stamps', p) : null] as const))
      .then((entries) => alive && setSigs(Object.fromEntries(entries)));
    return () => { alive = false; };
  }, [approvals.data]);

  if (report.isError) return <ErrorState message={toArabicError(report.error)} />;
  if (!report.data || !program.data || !settings.data) return <Spinner className="min-h-dvh" />;
  if (!approved && !isStaff) return <Navigate to={`/reports/${id}`} replace />;
  const r = report.data;
  const p = program.data;
  const s = settings.data;
  const active = approvals.data?.filter((a) => a.status === 'active') ?? [];
  const coord = active.find((a) => a.level === 'coordinator');
  const principal = active.find((a) => a.level === 'principal');
  const verifyUrl = r.verification_token ? `${window.location.origin}/verify/${r.verification_token}` : null;

  return (
    <div className="min-h-dvh bg-stone-200 py-6 print:bg-white print:py-0">
      <div className="mx-auto mb-4 flex max-w-[210mm] flex-wrap items-center gap-2 px-4 print:hidden">
        <Link to={`/reports/${id}`} className="me-auto inline-flex items-center gap-1 text-sm font-semibold text-brand-800"><ArrowRight className="size-4" />العودة للتقرير</Link>
        <Button variant="secondary" icon={Printer} onClick={printPage}>طباعة</Button>
        <Button icon={FileDown} loading={busy} disabled={images === null} onClick={async () => {
          setBusy(true);
          try { await exportElementToPdf(ref.current!, `تقرير-${p.code}-v${r.version}`); } catch (e) { toast.error(e); } finally { setBusy(false); }
        }}>تنزيل PDF</Button>
      </div>
      <article ref={ref} dir="rtl" className="official-doc relative mx-auto w-full max-w-[210mm] space-y-3 bg-white p-[10mm] shadow-xl print:max-w-none print:p-0 print:shadow-none">
        {!approved && <div className="pointer-events-none absolute inset-0 grid place-items-center text-6xl font-extrabold text-rose-600/10 rotate-[-25deg]" aria-hidden>نسخة غير معتمدة</div>}
        <OfficialHeader title={`تقرير تنفيذ برنامج: ${p.title}`} subtitle={`رمز البرنامج ${p.code}`} />
        <ReportContent report={r} program={p} fieldName={fields.data?.find((f) => f.id === p.field_id)?.name} attachments={attachments.data} />
        {images && images.length > 0 && (
          <section data-pdf-block className="print-avoid rounded-xl border border-stone-200 p-3">
            <h3 className="mb-2 border-b border-gold-200 pb-1 text-sm font-extrabold text-brand-800">صور الشواهد</h3>
            <div className={`grid gap-2 ${images.length === 1 ? 'grid-cols-1' : images.length <= 4 ? 'grid-cols-2' : 'grid-cols-3'}`}>
              {images.map((im) => (
                <figure key={im.id} className="print-avoid overflow-hidden rounded-lg border border-stone-200">
                  <img src={im.src} alt={im.caption ?? 'شاهد'} className="aspect-[4/3] w-full object-cover" />
                  {im.caption && <figcaption className="p-1 text-center text-[10px] text-stone-600">{im.caption}</figcaption>}
                </figure>
              ))}
            </div>
          </section>
        )}
        <section data-pdf-block className="print-avoid">
          <div className="grid grid-cols-3 items-end gap-4 pt-4 text-center text-sm">
            <div>
              <p className="font-bold">رائدة النشاط</p>
              <p className="text-xs text-stone-600">{coord?.approver_name ?? s.coordinator_name ?? '—'}</p>
              <div className="mt-1 grid h-16 place-items-center">{sigs['sig-coordinator'] ? <img src={sigs['sig-coordinator']!} alt="توقيع رائدة النشاط" className="max-h-16" /> : <span className="text-xs text-stone-300">........................</span>}</div>
              {coord && <p className="text-[10px] text-stone-500">{formatBoth(coord.created_at)}</p>}
            </div>
            <div className="grid place-items-center">
              {approved && s.pdf_show_stamp && sigs.stamp ? <img src={sigs.stamp} alt="ختم المدرسة" className="max-h-28 opacity-90" /> : <span className="text-[10px] text-stone-300">{approved ? '' : 'يظهر الختم بعد الاعتماد'}</span>}
            </div>
            <div>
              <p className="font-bold">مديرة المدرسة</p>
              <p className="text-xs text-stone-600">{principal?.approver_name ?? s.principal_name ?? '—'}</p>
              <div className="mt-1 grid h-16 place-items-center">{sigs['sig-principal'] ? <img src={sigs['sig-principal']!} alt="توقيع المديرة" className="max-h-16" /> : <span className="text-xs text-stone-300">........................</span>}</div>
              {principal && <p className="text-[10px] text-stone-500">تاريخ الاعتماد: {formatBoth(principal.created_at)}</p>}
            </div>
          </div>
        </section>
        <footer data-pdf-block className="flex items-end justify-between gap-4 border-t border-stone-300 pt-2 text-[10px] text-stone-500">
          <div>
            <p>رقم نسخة التقرير: {r.version} • تاريخ الإنشاء: {formatDateTime(new Date().toISOString())}</p>
            <p>المنفذة: {r.executors ?? '—'}{r.collaborators_text ? ` • المتعاونات: ${r.collaborators_text}` : ''}</p>
            {s.pdf_footer_text && <p>{s.pdf_footer_text}</p>}
          </div>
          {approved && s.pdf_show_qr && verifyUrl && <div className="text-center"><QrCode value={verifyUrl} size={72} /><p>للتحقق</p></div>}
        </footer>
      </article>
    </div>
  );
}
