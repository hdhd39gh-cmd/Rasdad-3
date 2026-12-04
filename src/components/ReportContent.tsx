// محتوى التقرير (يُستخدم في صفحة العرض والنسخة الرسمية)
import type { Program, Report, Attachment } from '@/lib/types';
import { IMPACT_TOOL_LABELS } from '@/lib/constants';
import { formatBoth } from '@/lib/dates';
import { improvementPct } from '@/lib/calc';

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section data-pdf-block className="print-avoid rounded-xl border border-stone-200 p-3">
      <h3 className="mb-2 border-b border-gold-200 pb-1 text-sm font-extrabold text-brand-800">{title}</h3>
      {children}
    </section>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return <div className="flex gap-2 py-0.5 text-sm"><span className="w-36 shrink-0 font-semibold text-stone-600">{label}:</span><span className="whitespace-pre-line break-words text-stone-900">{value || '—'}</span></div>;
}

export function ReportContent({ report: r, program: p, fieldName, attachments }: { report: Report; program: Program; fieldName?: string; attachments?: Attachment[] }) {
  const imp = improvementPct(r.pre_score, r.post_score);
  const text = (t: string | null) => t ? <p className="whitespace-pre-line text-sm leading-7">{t}</p> : <p className="text-sm text-stone-400">—</p>;
  return (
    <div className="space-y-3">
      <Section title="بيانات البرنامج والتنفيذ">
        <div className="grid sm:grid-cols-2 print:grid-cols-2">
          <Row label="البرنامج" value={p.title} />
          <Row label="الرمز" value={<span dir="ltr">{p.code}</span>} />
          <Row label="المجال" value={fieldName} />
          <Row label="تاريخ التنفيذ" value={formatBoth(r.executed_on)} />
          <Row label="الوقت والمكان" value={[r.executed_time?.slice(0, 5), r.location].filter(Boolean).join(' — ')} />
          <Row label="الفئة المستهدفة" value={r.target_group} />
          <Row label="عدد المستفيدات" value={r.actual_beneficiaries} />
          <Row label="المنفذة" value={r.executors} />
          <Row label="المتعاونات" value={r.collaborators_text} />
        </div>
      </Section>
      <Section title="أهداف التنفيذ">{text(r.objectives)}</Section>
      <Section title="وصف خطوات التنفيذ">{text(r.steps)}</Section>
      {r.activities && <Section title="الأنشطة المنفذة">{text(r.activities)}</Section>}
      {r.resources_used && <Section title="الموارد المستخدمة">{text(r.resources_used)}</Section>}
      <Section title="النتائج المحققة">{text(r.results)}</Section>
      <div className="grid gap-3 sm:grid-cols-2 print:grid-cols-2">
        <Section title="نقاط القوة">{text(r.strengths)}</Section>
        <Section title="التحديات والصعوبات">{text(r.challenges)}</Section>
        <Section title="الحلول والإجراءات">{text(r.solutions)}</Section>
        <Section title="التوصيات وخطة التحسين">{text(r.recommendations)}</Section>
      </div>
      <Section title="قياس الأثر">
        <div className="grid sm:grid-cols-2 print:grid-cols-2">
          <Row label="نسبة تحقق الأهداف" value={r.goals_achievement_pct != null ? `${r.goals_achievement_pct}%` : null} />
          <Row label="أداة القياس" value={r.impact_tool ? IMPACT_TOOL_LABELS[r.impact_tool] : null} />
          <Row label="القياس القبلي" value={r.pre_score} />
          <Row label="القياس البعدي" value={r.post_score} />
          <Row label="نسبة التحسن" value={imp != null ? `${imp}%` : null} />
          <Row label="مستوى الرضا" value={r.satisfaction ? `${r.satisfaction} من 5` : null} />
        </div>
      </Section>
      {attachments && attachments.some((a) => a.kind !== 'image') && (
        <Section title="مرفقات أخرى">
          <ul className="list-inside list-disc text-sm">{attachments.filter((a) => a.kind !== 'image').map((a) => <li key={a.id}>{a.caption || a.display_name}</li>)}</ul>
        </Section>
      )}
    </div>
  );
}
