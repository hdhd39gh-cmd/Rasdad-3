// نموذج البرنامج/المناسبة بكل الحقول المطلوبة
import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { programSchema, type ProgramForm, emptyToNull, linesToArray } from '@/lib/validation';
import type { Program } from '@/lib/types';
import { useFields, usePlansLookup, useTerms, useSettings } from '@/hooks/useLookups';
import { GRADES, GRADE_LABELS, IMPACT_TOOL_LABELS, OCCASION_LABELS, PRIORITY_LABELS, PROGRAM_TYPE_LABELS } from '@/lib/constants';
import { formatHijri } from '@/lib/dates';
import { Button, Field, Input, Select, Textarea } from './ui/ui';
import { Modal } from './ui/Modal';
import { useToast } from './ui/Toast';

export function ProgramFormModal({ open, onClose, program, onSaved }: { open: boolean; onClose: () => void; program?: Program | null; onSaved?: (id: string) => void }) {
  const fields = useFields();
  const plans = usePlansLookup();
  const terms = useTerms();
  const settings = useSettings();
  const toast = useToast();
  const qc = useQueryClient();
  const form = useForm<ProgramForm>({ resolver: zodResolver(programSchema) });
  const e = form.formState.errors;
  const startDate = form.watch('start_date');
  const typeLabels = Object.fromEntries((settings.data?.program_types ?? []).map((t) => [t.key, t.label]));

  useEffect(() => {
    if (!open) return;
    form.reset(program ? {
      title: program.title, program_type: program.program_type, field_id: program.field_id ?? '', plan_id: program.plan_id ?? '', term_id: program.term_id ?? '',
      description: program.description ?? '', general_goal: program.general_goal ?? '', detailed_goals: program.detailed_goals.join('\n'),
      target_group: program.target_group ?? '', stage: program.stage ?? '', grades: program.grades, expected_beneficiaries: program.expected_beneficiaries ?? '',
      start_date: program.start_date ?? '', end_date: program.end_date ?? '', hijri_label: program.hijri_label ?? '', start_time: program.start_time?.slice(0, 5) ?? '',
      location: program.location ?? '', duration_label: program.duration_label ?? '', resources: program.resources ?? '', budget: program.budget ?? '',
      success_indicator: program.success_indicator ?? '', impact_tool: program.impact_tool ?? '', reference_url: program.reference_url ?? '',
      occasion: program.occasion ?? '', is_public: program.is_public, priority: program.priority,
    } : { program_type: 'program', priority: 'medium', grades: [], is_public: false, stage: 'ابتدائي', term_id: terms.data?.find((t) => t.is_current)?.id ?? '' });
  }, [open, program, form, terms.data]);

  const save = useMutation({
    mutationFn: async (v: ProgramForm) => {
      const parsed = programSchema.parse(v);
      const row = {
        ...emptyToNull({ ...parsed, detailed_goals: undefined }),
        detailed_goals: linesToArray(parsed.detailed_goals),
        hijri_label: parsed.hijri_label || (parsed.start_date ? formatHijri(parsed.start_date) : null),
      };
      if (program) {
        const { error } = await supabase.from('programs').update(row).eq('id', program.id);
        if (error) throw error;
        return program.id;
      }
      const { data, error } = await supabase.from('programs').insert(row).select('id').single();
      if (error) throw error;
      return data.id as string;
    },
    onSuccess: (id) => {
      toast.success('تم حفظ البرنامج');
      qc.invalidateQueries({ queryKey: ['programs'] });
      qc.invalidateQueries({ queryKey: ['program', id] });
      onSaved?.(id);
      onClose();
    },
    onError: (err) => toast.error(err),
  });

  return (
    <Modal open={open} onClose={onClose} title={program ? `تعديل: ${program.title}` : 'برنامج / مناسبة جديدة'} size="xl" footer={<>
      <Button variant="secondary" onClick={onClose}>إلغاء</Button>
      <Button loading={save.isPending} onClick={form.handleSubmit((v) => save.mutate(v))}>حفظ</Button>
    </>}>
      <form className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" onSubmit={(ev) => ev.preventDefault()} noValidate>
        <Field label="اسم البرنامج" error={e.title?.message} required className="sm:col-span-2">{(p) => <Input {...p} {...form.register('title')} />}</Field>
        <Field label="النوع">{(p) => <Select {...p} {...form.register('program_type')}>{Object.entries(PROGRAM_TYPE_LABELS).map(([k, l]) => <option key={k} value={k}>{typeLabels[k] ?? l}</option>)}</Select>}</Field>
        <Field label="مجال النشاط">{(p) => <Select {...p} {...form.register('field_id')}><option value="">—</option>{fields.data?.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</Select>}</Field>
        <Field label="الخطة المرتبطة">{(p) => <Select {...p} {...form.register('plan_id')}><option value="">—</option>{plans.data?.map((x) => <option key={x.id} value={x.id}>{x.title}</option>)}</Select>}</Field>
        <Field label="الفصل الدراسي">{(p) => <Select {...p} {...form.register('term_id')}><option value="">—</option>{terms.data?.map((t) => <option key={t.id} value={t.id}>{t.year_label} — {t.term_label}</option>)}</Select>}</Field>
        <Field label="وصف البرنامج" className="sm:col-span-2 lg:col-span-3">{(p) => <Textarea {...p} rows={3} {...form.register('description')} />}</Field>
        <Field label="الهدف العام" className="sm:col-span-2 lg:col-span-1">{(p) => <Textarea {...p} rows={3} {...form.register('general_goal')} />}</Field>
        <Field label="الأهداف التفصيلية" hint="هدف في كل سطر" className="sm:col-span-2">{(p) => <Textarea {...p} rows={3} {...form.register('detailed_goals')} />}</Field>
        <Field label="الفئة المستهدفة">{(p) => <Input {...p} {...form.register('target_group')} />}</Field>
        <Field label="المرحلة">{(p) => <Input {...p} {...form.register('stage')} />}</Field>
        <Field label="العدد المتوقع للمستفيدات" error={e.expected_beneficiaries?.message}>{(p) => <Input {...p} type="number" inputMode="numeric" min={0} {...form.register('expected_beneficiaries')} />}</Field>
        <fieldset className="sm:col-span-2 lg:col-span-3">
          <legend className="mb-1.5 text-sm font-semibold text-stone-700">الصفوف</legend>
          <div className="flex flex-wrap gap-2">
            {GRADES.map((g) => (
              <label key={g} className="flex items-center gap-1.5 rounded-xl bg-sand-50 px-3 py-1.5 text-sm ring-1 ring-stone-200">
                <input type="checkbox" value={g} {...form.register('grades')} className="accent-brand-700" /> {GRADE_LABELS[g]}
              </label>
            ))}
          </div>
        </fieldset>
        <Field label="تاريخ التنفيذ (ميلادي)" hint={startDate ? `يوافق ${formatHijri(startDate)}` : undefined}>{(p) => <Input {...p} type="date" {...form.register('start_date')} />}</Field>
        <Field label="تاريخ الانتهاء" error={e.end_date?.message}>{(p) => <Input {...p} type="date" {...form.register('end_date')} />}</Field>
        <Field label="التاريخ الهجري (اختياري)" hint="يُحسب تلقائيًا إن تُرك فارغًا">{(p) => <Input {...p} {...form.register('hijri_label')} />}</Field>
        <Field label="وقت التنفيذ">{(p) => <Input {...p} type="time" {...form.register('start_time')} />}</Field>
        <Field label="مكان التنفيذ">{(p) => <Input {...p} {...form.register('location')} />}</Field>
        <Field label="مدة التنفيذ">{(p) => <Input {...p} placeholder="حصتان، يوم، أسبوع…" {...form.register('duration_label')} />}</Field>
        <Field label="الموارد المطلوبة" className="sm:col-span-2">{(p) => <Textarea {...p} rows={2} {...form.register('resources')} />}</Field>
        <Field label="الميزانية (ريال)" error={e.budget?.message}>{(p) => <Input {...p} type="number" min={0} inputMode="decimal" {...form.register('budget')} />}</Field>
        <Field label="مؤشر النجاح المستهدف" className="sm:col-span-2">{(p) => <Input {...p} {...form.register('success_indicator')} />}</Field>
        <Field label="أداة قياس الأثر">{(p) => <Select {...p} {...form.register('impact_tool')}><option value="">—</option>{Object.entries(IMPACT_TOOL_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>}</Field>
        <Field label="رابط المحتوى المرجعي (بوابة عين أو غيرها)" error={e.reference_url?.message} hint="يفتح في تبويب جديد عبر زر «فتح محتوى بوابة عين»" className="sm:col-span-2">
          {(p) => <Input {...p} dir="ltr" placeholder="https://ien.edu.sa/..." {...form.register('reference_url')} />}
        </Field>
        <Field label="نوع المناسبة">{(p) => <Select {...p} {...form.register('occasion')}><option value="">ليست مناسبة</option>{Object.entries(OCCASION_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>}</Field>
        <Field label="الأولوية">{(p) => <Select {...p} {...form.register('priority')}>{Object.entries(PRIORITY_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>}</Field>
        <label className="flex items-center gap-2 self-end rounded-xl bg-sand-50 px-3 py-2.5 text-sm ring-1 ring-stone-200 sm:col-span-2">
          <input type="checkbox" className="accent-brand-700" {...form.register('is_public')} /> برنامج عام يظهر لجميع المعلمات (للاطلاع)
        </label>
      </form>
    </Modal>
  );
}
