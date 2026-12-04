// تفاصيل قياس الأثر: الأسئلة، رابط/QR الاستبانة، نتائج قبل وبعد، الإجابات، الرسوم، التحليل الآلي والتوصيات، التصدير
import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { TrendingUp, Copy, Trash2, Plus, FileDown, ArrowUp, ArrowDown } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { supabase } from '@/lib/supabase';
import { unwrap, toArabicError } from '@/lib/errors';
import type { ImpactQuestion, Measurement } from '@/lib/types';
import { Button, Card, ErrorState, Field, Input, PageHeader, Select, Spinner, StatCard, Badge } from '@/components/ui/ui';
import { QrCode } from '@/components/ui/QrCode';
import { OfficialHeader } from '@/components/OfficialHeader';
import { useToast } from '@/components/ui/Toast';
import { IMPACT_TOOL_LABELS } from '@/lib/constants';
import { IMPACT_LEVEL_LABELS, impactAnalysis, improvementPct } from '@/lib/calc';
import { plainText } from '@/lib/sanitize';
import { exportElementToPdf } from '@/lib/pdf';

interface Summary { responses: number; avg_satisfaction: number | null; avg_pre: number | null; avg_post: number | null; satisfaction_dist: Record<string, number>; pre_score: number | null; post_score: number | null; participation_rate: number | null }

export default function ImpactDetailPage() {
  const { id = '' } = useParams();
  const toast = useToast();
  const qc = useQueryClient();
  const ref = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState(false);
  const m = useQuery({ queryKey: ['impact', id], queryFn: async () => unwrap(await supabase.from('impact_measurements').select('*, programs(title, code)').eq('id', id).single()) as Measurement & { programs: { title: string; code: string } } });
  const qs = useQuery({ queryKey: ['impact', id, 'questions'], queryFn: async () => unwrap(await supabase.from('impact_questions').select('*').eq('measurement_id', id).eq('status', 'active').order('sort_order')) as ImpactQuestion[] });
  const sum = useQuery({ queryKey: ['impact', id, 'summary'], queryFn: async () => unwrap(await supabase.rpc('impact_summary', { p_measurement: id })) as Summary });
  const [vals, setVals] = useState({ pre_score: '', post_score: '', participation_rate: '', target_count: '', notes: '', tool: 'survey' });
  useEffect(() => {
    if (m.data) setVals({ pre_score: m.data.pre_score?.toString() ?? '', post_score: m.data.post_score?.toString() ?? '', participation_rate: m.data.participation_rate?.toString() ?? '', target_count: m.data.target_count?.toString() ?? '', notes: m.data.notes ?? '', tool: m.data.tool });
  }, [m.data]);
  const [newQ, setNewQ] = useState({ question: '', qtype: 'rating' });
  const [manual, setManual] = useState({ phase: 'post', score: '', satisfaction: '' });
  const inval = () => qc.invalidateQueries({ queryKey: ['impact', id] });

  const num = (s: string, max = 100) => { if (s === '') return null; const n = Number(s); if (!Number.isFinite(n) || n < 0 || n > max) throw new Error(`القيمة يجب أن تكون بين 0 و${max}`); return n; };
  const saveM = useMutation({
    mutationFn: async (patch?: Partial<Measurement>) => unwrap(await supabase.from('impact_measurements').update(patch ?? {
      pre_score: num(vals.pre_score), post_score: num(vals.post_score), participation_rate: num(vals.participation_rate),
      target_count: vals.target_count === '' ? null : Math.round(num(vals.target_count, 100000)!), notes: plainText(vals.notes) || null, tool: vals.tool,
    }).eq('id', id)),
    onSuccess: () => { toast.success('تم الحفظ'); inval(); },
    onError: (e) => toast.error(e),
  });
  const addQ = useMutation({
    mutationFn: async () => {
      const q = plainText(newQ.question);
      if (q.length < 3) throw new Error('نص السؤال قصير');
      unwrap(await supabase.from('impact_questions').insert({ measurement_id: id, question: q.slice(0, 300), qtype: newQ.qtype, sort_order: (qs.data?.length ?? 0) + 1 }));
    },
    onSuccess: () => { setNewQ({ question: '', qtype: 'rating' }); inval(); },
    onError: (e) => toast.error(e),
  });
  const updQ = useMutation({
    mutationFn: async ({ qid, patch }: { qid: string; patch: Partial<ImpactQuestion> & { status?: string } }) => unwrap(await supabase.from('impact_questions').update(patch).eq('id', qid)),
    onSuccess: inval, onError: (e) => toast.error(e),
  });
  const addResp = useMutation({
    mutationFn: async () => unwrap(await supabase.from('impact_responses').insert({ measurement_id: id, phase: manual.phase, score: num(manual.score), satisfaction: manual.satisfaction ? Math.min(5, Math.max(1, Number(manual.satisfaction))) : null, respondent_type: 'other' })),
    onSuccess: () => { toast.success('أضيفت النتيجة'); setManual({ ...manual, score: '', satisfaction: '' }); inval(); },
    onError: (e) => toast.error(e),
  });

  if (m.isError) return <ErrorState message={toArabicError(m.error)} />;
  if (!m.data) return <Spinner />;
  const s = sum.data;
  const pre = m.data.pre_score ?? s?.avg_pre ?? null;
  const post = m.data.post_score ?? s?.avg_post ?? null;
  const analysis = impactAnalysis({ pre, post, avgSatisfaction: s?.avg_satisfaction ?? null, responses: s?.responses ?? 0, participationRate: m.data.participation_rate, targetCount: m.data.target_count });
  const surveyUrl = `${window.location.origin}/s/${m.data.survey_token}`;
  const dist = [1, 2, 3, 4, 5].map((n) => ({ name: `${n}`, value: s?.satisfaction_dist?.[n] ?? 0 }));

  return (
    <div>
      <PageHeader icon={TrendingUp} title={m.data.title} description={`${m.data.programs.title} • ${IMPACT_TOOL_LABELS[m.data.tool]}`}
        actions={<Button icon={FileDown} loading={busy} onClick={async () => { setBusy(true); try { await exportElementToPdf(ref.current!, `قياس-أثر-${m.data!.programs.code}`); } catch (e) { toast.error(e); } finally { setBusy(false); } }}>تقرير قياس الأثر PDF</Button>} />
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <div ref={ref} className="space-y-4 bg-sand-50">
            <div className="pdf-only" data-pdf-block><OfficialHeader title={`تقرير قياس أثر: ${m.data.programs.title}`} subtitle={m.data.title} /></div>
            <div data-pdf-block className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <StatCard label="عدد الاستجابات" value={s?.responses ?? 0} />
              <StatCard label="متوسط الرضا" value={s?.avg_satisfaction != null ? `${s.avg_satisfaction} / 5` : '—'} tone="gold" />
              <StatCard label="قبل / بعد" value={`${pre ?? '—'} / ${post ?? '—'}`} tone="sky" />
              <StatCard label="نسبة التحسن" value={improvementPct(pre, post) != null ? `${improvementPct(pre, post)}%` : '—'} tone="emerald" />
            </div>
            <Card data-pdf-block title="الرسم البياني للنتائج">
              <div className="grid gap-4 md:grid-cols-2">
                <div style={{ height: 220 }} dir="ltr" role="img" aria-label="مقارنة القياس القبلي والبعدي">
                  <ResponsiveContainer><BarChart data={[{ name: 'قبلي', value: pre ?? 0 }, { name: 'بعدي', value: post ?? 0 }]}>
                    <CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="name" tick={{ fontFamily: 'Tajawal' }} reversed /><YAxis domain={[0, 100]} orientation="right" /><Tooltip /><Bar dataKey="value" name="الدرجة" fill="#0f4c5c" radius={[6, 6, 0, 0]} />
                  </BarChart></ResponsiveContainer>
                </div>
                <div style={{ height: 220 }} dir="ltr" role="img" aria-label="توزيع مستويات الرضا">
                  <ResponsiveContainer><BarChart data={dist}>
                    <CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="name" reversed /><YAxis allowDecimals={false} orientation="right" /><Tooltip /><Bar dataKey="value" name="عدد" fill="#b08d57" radius={[6, 6, 0, 0]} />
                  </BarChart></ResponsiveContainer>
                </div>
              </div>
            </Card>
            <Card data-pdf-block title={<span className="flex items-center gap-2">التحليل الآلي <Badge tone="bg-brand-50 text-brand-800 ring-brand-200">{IMPACT_LEVEL_LABELS[analysis.level]}</Badge></span>}>
              <p className="mb-2 text-xs text-stone-500">تحليل مبني على البيانات المدخلة فقط دون افتراضات.</p>
              <ul className="list-inside list-disc space-y-1 text-sm">{analysis.summary.map((x) => <li key={x}>{x}</li>)}</ul>
              <h3 className="mt-3 text-sm font-bold text-brand-800">التوصيات</h3>
              <ul className="list-inside list-disc space-y-1 text-sm">{analysis.recommendations.map((x) => <li key={x}>{x}</li>)}</ul>
              {m.data.notes && <p className="mt-3 whitespace-pre-line rounded-xl bg-sand-50 p-3 text-sm">{m.data.notes}</p>}
            </Card>
          </div>
          <Card title="أسئلة التقييم">
            <ol className="space-y-2">{qs.data?.map((q, i) => (
              <li key={q.id} className="flex flex-wrap items-center gap-2 rounded-xl bg-sand-50 p-2">
                <span className="w-6 text-center text-sm font-bold">{i + 1}</span>
                <Input className="min-w-0 flex-1" defaultValue={q.question} maxLength={300} aria-label={`نص السؤال ${i + 1}`} onBlur={(e) => e.target.value !== q.question && updQ.mutate({ qid: q.id, patch: { question: plainText(e.target.value) } })} />
                <Select className="w-auto" value={q.qtype} onChange={(e) => updQ.mutate({ qid: q.id, patch: { qtype: e.target.value as ImpactQuestion['qtype'] } })} aria-label="نوع السؤال"><option value="rating">تقييم 1-5</option><option value="yesno">نعم/لا</option><option value="text">نص</option></Select>
                <Button size="sm" variant="ghost" icon={ArrowUp} aria-label="تحريك لأعلى" disabled={i === 0} onClick={() => { const prev = qs.data![i - 1]; updQ.mutate({ qid: q.id, patch: { sort_order: prev.sort_order - 1 } }); }} />
                <Button size="sm" variant="ghost" icon={ArrowDown} aria-label="تحريك لأسفل" disabled={i === qs.data!.length - 1} onClick={() => { const nx = qs.data![i + 1]; updQ.mutate({ qid: q.id, patch: { sort_order: nx.sort_order + 1 } }); }} />
                <Button size="sm" variant="ghost" icon={Trash2} className="text-rose-700" aria-label="حذف السؤال" onClick={() => updQ.mutate({ qid: q.id, patch: { status: 'archived' } })} />
              </li>
            ))}</ol>
            <form className="mt-3 flex flex-col gap-2 sm:flex-row" onSubmit={(e) => { e.preventDefault(); addQ.mutate(); }}>
              <Input placeholder="سؤال جديد" value={newQ.question} maxLength={300} onChange={(e) => setNewQ({ ...newQ, question: e.target.value })} aria-label="سؤال جديد" />
              <Select className="sm:w-40" value={newQ.qtype} onChange={(e) => setNewQ({ ...newQ, qtype: e.target.value })} aria-label="نوع السؤال الجديد"><option value="rating">تقييم 1-5</option><option value="yesno">نعم/لا</option><option value="text">نص</option></Select>
              <Button type="submit" icon={Plus} loading={addQ.isPending}>إضافة</Button>
            </form>
          </Card>
        </div>
        <div className="space-y-4">
          <Card title="رابط الاستبانة و QR">
            <div className="flex flex-col items-center gap-3">
              <QrCode value={surveyUrl} size={160} />
              <div className="flex w-full gap-2"><Input dir="ltr" readOnly value={surveyUrl} aria-label="رابط الاستبانة" className="text-xs" />
                <Button variant="secondary" icon={Copy} aria-label="نسخ الرابط" onClick={() => navigator.clipboard.writeText(surveyUrl).then(() => toast.success('تم نسخ الرابط'))} /></div>
              <Button className="w-full" variant={m.data.survey_open ? 'danger' : 'success'} onClick={() => saveM.mutate({ survey_open: !m.data!.survey_open })}>{m.data.survey_open ? 'إغلاق الاستبانة' : 'فتح الاستبانة للاستجابة'}</Button>
            </div>
          </Card>
          <Card title="نتائج القياس">
            <div className="space-y-3">
              <Field label="الأداة">{(p) => <Select {...p} value={vals.tool} onChange={(e) => setVals({ ...vals, tool: e.target.value })}>{Object.entries(IMPACT_TOOL_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>}</Field>
              <div className="grid grid-cols-2 gap-2">
                <Field label="قبل (من 100)">{(p) => <Input {...p} type="number" min={0} max={100} value={vals.pre_score} onChange={(e) => setVals({ ...vals, pre_score: e.target.value })} />}</Field>
                <Field label="بعد (من 100)">{(p) => <Input {...p} type="number" min={0} max={100} value={vals.post_score} onChange={(e) => setVals({ ...vals, post_score: e.target.value })} />}</Field>
                <Field label="نسبة المشاركة %">{(p) => <Input {...p} type="number" min={0} max={100} value={vals.participation_rate} onChange={(e) => setVals({ ...vals, participation_rate: e.target.value })} />}</Field>
                <Field label="العدد المستهدف">{(p) => <Input {...p} type="number" min={0} value={vals.target_count} onChange={(e) => setVals({ ...vals, target_count: e.target.value })} />}</Field>
              </div>
              <Field label="ملاحظات">{(p) => <Input {...p} value={vals.notes} maxLength={2000} onChange={(e) => setVals({ ...vals, notes: e.target.value })} />}</Field>
              <Button className="w-full" loading={saveM.isPending} onClick={() => saveM.mutate(undefined)}>حفظ النتائج</Button>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="accent-brand-700" checked={m.data.include_in_report} onChange={(e) => saveM.mutate({ include_in_report: e.target.checked })} />دمج في التقرير النهائي للبرنامج</label>
            </div>
          </Card>
          <Card title="إدخال نتيجة فردية (اختبار/ملاحظة)">
            <div className="grid grid-cols-3 gap-2">
              <Select value={manual.phase} onChange={(e) => setManual({ ...manual, phase: e.target.value })} aria-label="المرحلة"><option value="pre">قبلي</option><option value="post">بعدي</option></Select>
              <Input type="number" min={0} max={100} placeholder="الدرجة" value={manual.score} onChange={(e) => setManual({ ...manual, score: e.target.value })} aria-label="الدرجة" />
              <Input type="number" min={1} max={5} placeholder="الرضا" value={manual.satisfaction} onChange={(e) => setManual({ ...manual, satisfaction: e.target.value })} aria-label="الرضا" />
            </div>
            <Button className="mt-2 w-full" variant="secondary" loading={addResp.isPending} disabled={!manual.score && !manual.satisfaction} onClick={() => addResp.mutate()}>إضافة</Button>
          </Card>
        </div>
      </div>
    </div>
  );
}
