// التوقيع والختم: رسم التوقيع أو رفعه، ورفع ختم المدرسة (للمديرة)؛ التخزين خاص والعرض بروابط موقعة
import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { PenTool, Eraser, Save, Stamp } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { unwrap, toArabicError } from '@/lib/errors';
import type { Signature } from '@/lib/types';
import { useAuth } from '@/auth/AuthProvider';
import { P } from '@/lib/permissions';
import { Button, Card, ErrorState, PageHeader, Spinner } from '@/components/ui/ui';
import { FileUploader, type ReadyFile } from '@/components/ui/FileUploader';
import { SignedImage } from '@/components/ui/SignedImage';
import { useToast } from '@/components/ui/Toast';
import { uploadFile } from '@/lib/storage';
import { formatDateTime } from '@/lib/dates';

function SignaturePad({ onSave, saving }: { onSave: (file: File) => void; saving: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const [empty, setEmpty] = useState(true);
  useEffect(() => {
    const c = ref.current!;
    const ratio = window.devicePixelRatio || 1;
    c.width = c.offsetWidth * ratio;
    c.height = c.offsetHeight * ratio;
    const ctx = c.getContext('2d')!;
    ctx.scale(ratio, ratio);
    ctx.lineWidth = 2.4; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#0b3440';
  }, []);
  const pos = (e: React.PointerEvent) => { const r = ref.current!.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  return (
    <div>
      <canvas ref={ref} className="h-44 w-full touch-none rounded-2xl bg-white ring-2 ring-dashed ring-stone-300" aria-label="مساحة رسم التوقيع"
        onPointerDown={(e) => { drawing.current = true; const p = pos(e); const ctx = ref.current!.getContext('2d')!; ctx.beginPath(); ctx.moveTo(p.x, p.y); ref.current!.setPointerCapture(e.pointerId); }}
        onPointerMove={(e) => { if (!drawing.current) return; const p = pos(e); const ctx = ref.current!.getContext('2d')!; ctx.lineTo(p.x, p.y); ctx.stroke(); setEmpty(false); }}
        onPointerUp={() => { drawing.current = false; }} />
      <div className="mt-2 flex gap-2">
        <Button variant="secondary" icon={Eraser} onClick={() => { const c = ref.current!; c.getContext('2d')!.clearRect(0, 0, c.width, c.height); setEmpty(true); }}>مسح</Button>
        <Button icon={Save} disabled={empty} loading={saving} onClick={() => ref.current!.toBlob((b) => b && onSave(new File([b], 'signature.png', { type: 'image/png' })), 'image/png')}>حفظ التوقيع</Button>
      </div>
    </div>
  );
}

export default function SignaturesPage() {
  const { profile, can } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();
  const sigs = useQuery({ queryKey: ['signatures'], queryFn: async () => unwrap(await supabase.from('signatures').select('*').eq('is_active', true).order('created_at', { ascending: false })) as Signature[] });
  const save = useMutation({
    mutationFn: async ({ file, kind, ext }: { file: File; kind: 'signature' | 'stamp'; ext: string }) => {
      const path = await uploadFile('signatures-stamps', profile!.id, file, ext === 'jpeg' ? 'jpg' : ext);
      // إلغاء تفعيل السابق ثم تفعيل الجديد (توقيع واحد نشط لكل مستخدمة وختم واحد للمدرسة)
      if (kind === 'signature') unwrap(await supabase.from('signatures').update({ is_active: false }).eq('profile_id', profile!.id).eq('kind', 'signature').eq('is_active', true));
      else unwrap(await supabase.from('signatures').update({ is_active: false }).eq('kind', 'stamp').eq('is_active', true));
      const { error } = await supabase.from('signatures').insert({ profile_id: profile!.id, kind, storage_path: path, label: kind === 'stamp' ? 'ختم المدرسة' : profile!.full_name });
      if (error) { await supabase.storage.from('signatures-stamps').remove([path]); throw error; }
    },
    onSuccess: (_d, v) => { toast.success(v.kind === 'stamp' ? 'تم حفظ ختم المدرسة' : 'تم حفظ توقيعك'); qc.invalidateQueries({ queryKey: ['signatures'] }); },
    onError: (e) => toast.error(e),
  });
  const mine = sigs.data?.find((s) => s.profile_id === profile?.id && s.kind === 'signature');
  const stamp = sigs.data?.find((s) => s.kind === 'stamp');
  const upload = (kind: 'signature' | 'stamp') => (files: ReadyFile[]) => { const f = files[0]; if (f) save.mutate({ file: f.file, kind, ext: f.ext }); };

  return (
    <div>
      <PageHeader icon={PenTool} title="التوقيع والختم" description="يُستخدم التوقيع عند التوصية والاعتماد، ويظهر الختم في نسخة PDF بعد الاعتماد النهائي فقط" />
      {sigs.isError ? <ErrorState message={toArabicError(sigs.error)} /> : sigs.isLoading ? <Spinner /> : (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card title="توقيعي الإلكتروني">
            {mine ? (
              <div className="mb-4 rounded-2xl bg-sand-50 p-4 text-center">
                <SignedImage bucket="signatures-stamps" path={mine.storage_path} alt="توقيعي الحالي" className="mx-auto max-h-24 object-contain" />
                <p className="mt-2 text-xs text-stone-500">محفوظ منذ {formatDateTime(mine.created_at)}</p>
              </div>
            ) : <p className="mb-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">لم ترفعي توقيعك بعد.</p>}
            {can(P.signaturesOwn) || can(P.signaturesManage) ? (
              <>
                <p className="mb-2 text-sm font-semibold">ارسمي توقيعك:</p>
                <SignaturePad saving={save.isPending} onSave={(file) => save.mutate({ file, kind: 'signature', ext: 'png' })} />
                <p className="my-3 text-center text-xs text-stone-500">أو ارفعي صورة التوقيع (PNG بخلفية شفافة يفضل)</p>
                <FileUploader categories={['image']} maxMb={2} multiple={false} onReady={upload('signature')} onErrors={(e) => e.forEach((x) => toast.error(x))} label="رفع صورة التوقيع" />
              </>
            ) : null}
          </Card>
          {can(P.signaturesManage) && (
            <Card title={<span className="flex items-center gap-2"><Stamp className="size-4" />ختم المدرسة</span>}>
              {stamp ? (
                <div className="mb-4 rounded-2xl bg-sand-50 p-4 text-center">
                  <SignedImage bucket="signatures-stamps" path={stamp.storage_path} alt="ختم المدرسة" className="mx-auto max-h-36 object-contain" />
                  <p className="mt-2 text-xs text-stone-500">محفوظ منذ {formatDateTime(stamp.created_at)}</p>
                </div>
              ) : <p className="mb-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">لم يُرفع ختم المدرسة بعد.</p>}
              <FileUploader categories={['image']} maxMb={2} multiple={false} onReady={upload('stamp')} onErrors={(e) => e.forEach((x) => toast.error(x))} label="رفع صورة الختم (PNG شفاف)" />
              <p className="mt-3 text-xs text-stone-500">الختم محفوظ في مساحة خاصة ولا يظهر إلا في التقارير المعتمدة لمن يملك صلاحية عرضها.</p>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
