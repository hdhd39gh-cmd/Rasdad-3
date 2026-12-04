// قياس الأثر: قائمة القياسات لكل برنامج وإنشاء قياس جديد
import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { TrendingUp, Plus } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { unwrap, toArabicError } from '@/lib/errors';
import { Badge, Button, Card, EmptyState, ErrorState, Field, Input, PageHeader, Select, Spinner } from '@/components/ui/ui';
import { Modal } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/Toast';
import { IMPACT_TOOL_LABELS } from '@/lib/constants';
import { improvementPct } from '@/lib/calc';
import { formatGregorian } from '@/lib/dates';
import { plainText } from '@/lib/sanitize';
import type { ImpactTool } from '@/lib/types';

interface Row { id: string; title: string; tool: ImpactTool; pre_score: number | null; post_score: number | null; survey_open: boolean; created_at: string; program_id: string; programs: { title: string; code: string } | null }

export default function ImpactPage() {
  const [params] = useSearchParams();
  const nav = useNavigate();
  const toast = useToast();
  const [open, setOpen] = useState(!!params.get('program'));
  const [form, setForm] = useState({ program_id: params.get('program') ?? '', title: '', tool: 'survey' as ImpactTool });
  const list = useQuery({ queryKey: ['impact-list'], queryFn: async () => unwrap(await supabase.from('impact_measurements').select('id, title, tool, pre_score, post_score, survey_open, created_at, program_id, programs(title, code)').order('created_at', { ascending: false })) as unknown as Row[] });
  const programs = useQuery({ queryKey: ['impact-programs'], enabled: open, queryFn: async () => unwrap(await supabase.from('programs').select('id, title, code').neq('status', 'archived').order('title')) as { id: string; title: string; code: string }[] });
  const create = useMutation({
    mutationFn: async () => {
      if (!form.program_id) throw new Error('اختاري البرنامج');
      const title = plainText(form.title) || 'قياس أثر البرنامج';
      const { data, error } = await supabase.from('impact_measurements').insert({ program_id: form.program_id, title, tool: form.tool }).select('id').single();
      if (error) throw error;
      // أسئلة افتراضية قابلة للتعديل
      await supabase.from('impact_questions').insert([
        { measurement_id: data.id, question: 'استفدت من البرنامج في تعلم شيء جديد', qtype: 'rating', sort_order: 1 },
        { measurement_id: data.id, question: 'كان تنظيم البرنامج مناسبًا', qtype: 'rating', sort_order: 2 },
        { measurement_id: data.id, question: 'أرغب في المشاركة في برامج مشابهة', qtype: 'yesno', sort_order: 3 },
        { measurement_id: data.id, question: 'ما اقتراحك لتحسين البرنامج؟', qtype: 'text', sort_order: 4 },
      ]);
      return data.id as string;
    },
    onSuccess: (id) => { toast.success('تم إنشاء القياس'); nav(`/impact/${id}`); },
    onError: (e) => toast.error(e),
  });
  return (
    <div>
      <PageHeader icon={TrendingUp} title="قياس الأثر" description="أدوات القياس، الاستبانات وروابط QR، نتائج قبل وبعد، والتحليل الآلي" actions={<Button icon={Plus} onClick={() => setOpen(true)}>قياس جديد</Button>} />
      {list.isError ? <ErrorState message={toArabicError(list.error)} /> : !list.data ? <Spinner /> : !list.data.length ? <EmptyState icon={TrendingUp} title="لا توجد قياسات أثر" description="أنشئي قياسًا لأي برنامج وشاركي رابط الاستبانة." /> : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {list.data.map((m) => {
            const imp = improvementPct(m.pre_score, m.post_score);
            return (
              <Link key={m.id} to={`/impact/${m.id}`} className="block rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500">
                <Card className="h-full hover:ring-brand-300">
                  <p className="font-bold text-brand-900">{m.title}</p>
                  <p className="text-xs text-stone-500">{m.programs?.title} • {formatGregorian(m.created_at)}</p>
                  <div className="mt-2 flex flex-wrap gap-1"><Badge>{IMPACT_TOOL_LABELS[m.tool]}</Badge>{m.survey_open && <Badge tone="bg-emerald-50 text-emerald-800 ring-emerald-300">الاستبانة مفتوحة</Badge>}</div>
                  {imp != null && <p className="mt-3 text-sm">نسبة التحسن: <b className={imp >= 0 ? 'text-emerald-700' : 'text-rose-700'}>{imp}%</b></p>}
                </Card>
              </Link>
            );
          })}
        </div>
      )}
      <Modal open={open} onClose={() => setOpen(false)} title="قياس أثر جديد" size="sm" footer={<>
        <Button variant="secondary" onClick={() => setOpen(false)}>إلغاء</Button><Button loading={create.isPending} onClick={() => create.mutate()}>إنشاء</Button>
      </>}>
        <div className="space-y-3">
          <Field label="البرنامج" required>{(p) => <Select {...p} value={form.program_id} onChange={(e) => setForm({ ...form, program_id: e.target.value })}><option value="">— اختاري —</option>{programs.data?.map((x) => <option key={x.id} value={x.id}>{x.title}</option>)}</Select>}</Field>
          <Field label="عنوان القياس">{(p) => <Input {...p} value={form.title} maxLength={200} placeholder="قياس أثر البرنامج" onChange={(e) => setForm({ ...form, title: e.target.value })} />}</Field>
          <Field label="أداة القياس">{(p) => <Select {...p} value={form.tool} onChange={(e) => setForm({ ...form, tool: e.target.value as ImpactTool })}>{Object.entries(IMPACT_TOOL_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>}</Field>
        </div>
      </Modal>
    </div>
  );
}
