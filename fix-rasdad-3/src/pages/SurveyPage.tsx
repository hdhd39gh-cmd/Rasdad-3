// استبانة قياس الأثر العامة (من رابط أو QR) — لا تتطلب تسجيل دخول ولا تجمع بيانات شخصية
import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, Star } from 'lucide-react';
import { callFunction } from '@/lib/api';
import { toArabicError } from '@/lib/errors';
import { Button, Select, Spinner, Textarea, cx } from '@/components/ui/ui';

interface Survey { title: string; program_title: string; questions: { id: string; question: string; qtype: 'rating' | 'yesno' | 'text' }[] }

function Stars({ value, onChange, label }: { value?: number; onChange: (n: number) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex gap-1">
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" role="radio" aria-checked={value === n} aria-label={`${n} من 5`} onClick={() => onChange(n)}
          className="rounded-lg p-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-400">
          <Star className={cx('size-8', value && n <= value ? 'fill-gold-500 text-gold-500' : 'text-stone-300')} />
        </button>
      ))}
    </div>
  );
}

export default function SurveyPage() {
  const { token = '' } = useParams();
  const q = useQuery({ queryKey: ['survey', token], queryFn: () => callFunction<Survey>('impact-survey', undefined, { method: 'GET', query: { token }, auth: false }), retry: false });
  const [answers, setAnswers] = useState<Record<string, number | boolean | string>>({});
  const [satisfaction, setSatisfaction] = useState<number>();
  const [type, setType] = useState('student');
  const [phase, setPhase] = useState<'pre' | 'post'>('post');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setBusy(true); setError(null);
    try {
      await callFunction('impact-survey', { token, answers, satisfaction, respondent_type: type, phase }, { auth: false });
      setSent(true);
    } catch (e) { setError(toArabicError(e)); } finally { setBusy(false); }
  }

  return (
    <div className="min-h-dvh bg-sand-50 px-4 py-8">
      <main className="mx-auto max-w-xl rounded-3xl bg-white p-6 shadow ring-1 ring-stone-200">
        <img src="/logo.svg" alt="" className="mx-auto size-12 rounded-xl" />
        {q.isLoading ? <Spinner /> : q.isError ? <p role="alert" className="mt-6 text-center font-semibold text-rose-800">{toArabicError(q.error)}</p> : sent ? (
          <div className="mt-6 text-center"><CheckCircle2 className="mx-auto size-12 text-emerald-600" /><p className="mt-3 font-bold text-emerald-800">شكرًا لك، تم استلام إجابتك</p></div>
        ) : q.data && (
          <>
            <h1 className="mt-3 text-center text-lg font-extrabold text-brand-900">{q.data.title}</h1>
            <p className="text-center text-sm text-stone-500">{q.data.program_title}</p>
            <div className="mt-6 grid grid-cols-2 gap-3">
              <label className="space-y-1 text-sm font-semibold">أنا<Select value={type} onChange={(e) => setType(e.target.value)}><option value="student">طالبة</option><option value="parent">ولية أمر</option><option value="teacher">معلمة</option><option value="other">أخرى</option></Select></label>
              <label className="space-y-1 text-sm font-semibold">التوقيت<Select value={phase} onChange={(e) => setPhase(e.target.value as 'pre' | 'post')}><option value="post">بعد البرنامج</option><option value="pre">قبل البرنامج</option></Select></label>
            </div>
            <ol className="mt-6 space-y-5">
              {q.data.questions.map((qq, i) => (
                <li key={qq.id} className="rounded-2xl bg-sand-50 p-4">
                  <p className="mb-2 text-sm font-bold text-stone-800">{i + 1}. {qq.question}</p>
                  {qq.qtype === 'rating' && <Stars label={qq.question} value={answers[qq.id] as number} onChange={(n) => setAnswers((a) => ({ ...a, [qq.id]: n }))} />}
                  {qq.qtype === 'yesno' && (
                    <div className="flex gap-2">
                      {[true, false].map((v) => <Button key={String(v)} size="sm" variant={answers[qq.id] === v ? 'primary' : 'secondary'} onClick={() => setAnswers((a) => ({ ...a, [qq.id]: v }))}>{v ? 'نعم' : 'لا'}</Button>)}
                    </div>
                  )}
                  {qq.qtype === 'text' && <Textarea maxLength={500} value={(answers[qq.id] as string) ?? ''} onChange={(e) => setAnswers((a) => ({ ...a, [qq.id]: e.target.value }))} aria-label={qq.question} />}
                </li>
              ))}
              <li className="rounded-2xl bg-gold-50 p-4">
                <p className="mb-2 text-sm font-bold text-stone-800">مستوى رضاك العام عن البرنامج</p>
                <Stars label="مستوى الرضا" value={satisfaction} onChange={setSatisfaction} />
              </li>
            </ol>
            {error && <p role="alert" className="mt-4 text-sm font-semibold text-rose-800">{error}</p>}
            <Button className="mt-6 w-full" size="lg" loading={busy} onClick={submit} disabled={!Object.keys(answers).length && !satisfaction}>إرسال</Button>
          </>
        )}
      </main>
    </div>
  );
}
