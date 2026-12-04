import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { planSchema, type PlanForm, emptyToNull, linesToArray } from '@/lib/validation';
import type { Plan } from '@/lib/types';
import { useFields, useProfiles, useTerms } from '@/hooks/useLookups';
import { Button, Field, Input, Select, Textarea } from './ui/ui';
import { Modal } from './ui/Modal';
import { useToast } from './ui/Toast';

export function PlanFormModal({ open, onClose, plan }: { open: boolean; onClose: () => void; plan?: Plan | null }) {
  const terms = useTerms();
  const fields = useFields();
  const staff = useProfiles();
  const toast = useToast();
  const qc = useQueryClient();
  const form = useForm<PlanForm>({ resolver: zodResolver(planSchema) });
  const e = form.formState.errors;

  useEffect(() => {
    if (!open) return;
    form.reset(plan ? {
      title: plan.title, plan_type: plan.plan_type, term_id: plan.term_id ?? '', year_label: plan.year_label ?? '', vision: plan.vision ?? '',
      mission: plan.mission ?? '', general_goal: plan.general_goal ?? '', detailed_goals: plan.detailed_goals.join('\n'), field_id: plan.field_id ?? '',
      target_group: plan.target_group ?? '', need_addressed: plan.need_addressed ?? '', success_indicators: plan.success_indicators.join('\n'),
      responsible_ids: plan.responsible_ids, resources: plan.resources ?? '', budget: plan.budget ?? '', start_date: plan.start_date ?? '', end_date: plan.end_date ?? '',
    } : { plan_type: 'term', responsible_ids: [], term_id: terms.data?.find((t) => t.is_current)?.id ?? '' });
  }, [open, plan, form, terms.data]);

  const save = useMutation({
    mutationFn: async (v: PlanForm) => {
      const parsed = planSchema.parse(v);
      const row = {
        ...emptyToNull({ ...parsed, detailed_goals: undefined, success_indicators: undefined }),
        detailed_goals: linesToArray(parsed.detailed_goals), success_indicators: linesToArray(parsed.success_indicators),
        responsible_ids: parsed.responsible_ids,
      };
      const res = plan ? await supabase.from('activity_plans').update(row).eq('id', plan.id) : await supabase.from('activity_plans').insert(row);
      if (res.error) throw res.error;
    },
    onSuccess: () => { toast.success('تم حفظ الخطة'); qc.invalidateQueries({ queryKey: ['plans'] }); qc.invalidateQueries({ queryKey: ['plan'] }); onClose(); },
    onError: (err) => toast.error(err),
  });

  return (
    <Modal open={open} onClose={onClose} title={plan ? 'تعديل الخطة' : 'خطة جديدة'} size="lg" footer={<>
      <Button variant="secondary" onClick={onClose}>إلغاء</Button>
      <Button loading={save.isPending} onClick={form.handleSubmit((v) => save.mutate(v))}>حفظ</Button>
    </>}>
      <form className="grid gap-4 sm:grid-cols-2" onSubmit={(ev) => ev.preventDefault()} noValidate>
        <Field label="اسم الخطة" error={e.title?.message} required className="sm:col-span-2">{(p) => <Input {...p} {...form.register('title')} />}</Field>
        <Field label="نوع الخطة">{(p) => <Select {...p} {...form.register('plan_type')}><option value="term">فصلية</option><option value="annual">سنوية</option></Select>}</Field>
        <Field label="الفصل الدراسي">{(p) => <Select {...p} {...form.register('term_id')}><option value="">—</option>{terms.data?.map((t) => <option key={t.id} value={t.id}>{t.year_label} — {t.term_label}</option>)}</Select>}</Field>
        <Field label="العام الدراسي">{(p) => <Input {...p} placeholder="1448هـ" {...form.register('year_label')} />}</Field>
        <Field label="المجال">{(p) => <Select {...p} {...form.register('field_id')}><option value="">عام (كل المجالات)</option>{fields.data?.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</Select>}</Field>
        <Field label="الرؤية" error={e.vision?.message}>{(p) => <Textarea {...p} rows={2} {...form.register('vision')} />}</Field>
        <Field label="الرسالة" error={e.mission?.message}>{(p) => <Textarea {...p} rows={2} {...form.register('mission')} />}</Field>
        <Field label="الهدف العام" className="sm:col-span-2">{(p) => <Textarea {...p} rows={2} {...form.register('general_goal')} />}</Field>
        <Field label="الأهداف التفصيلية" hint="هدف في كل سطر">{(p) => <Textarea {...p} rows={4} {...form.register('detailed_goals')} />}</Field>
        <Field label="مؤشرات النجاح" hint="مؤشر في كل سطر">{(p) => <Textarea {...p} rows={4} {...form.register('success_indicators')} />}</Field>
        <Field label="الفئة المستهدفة">{(p) => <Input {...p} {...form.register('target_group')} />}</Field>
        <Field label="الميزانية التقديرية (ريال)" error={e.budget?.message}>{(p) => <Input {...p} type="number" min={0} inputMode="decimal" {...form.register('budget')} />}</Field>
        <Field label="الاحتياج الذي تعالجه الخطة" className="sm:col-span-2">{(p) => <Textarea {...p} rows={2} {...form.register('need_addressed')} />}</Field>
        <Field label="الموارد" className="sm:col-span-2">{(p) => <Textarea {...p} rows={2} {...form.register('resources')} />}</Field>
        <Field label="تاريخ البداية">{(p) => <Input {...p} type="date" {...form.register('start_date')} />}</Field>
        <Field label="تاريخ النهاية" error={e.end_date?.message}>{(p) => <Input {...p} type="date" {...form.register('end_date')} />}</Field>
        <Field label="المسؤولات" hint="اضغطي Ctrl أو اسحبي لاختيار أكثر من واحدة" className="sm:col-span-2">
          {(p) => <Select {...p} multiple size={5} {...form.register('responsible_ids')}>{staff.data?.map((s) => <option key={s.id} value={s.id}>{s.full_name}</option>)}</Select>}
        </Field>
      </form>
    </Modal>
  );
}
