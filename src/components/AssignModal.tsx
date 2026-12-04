// إسناد برنامج: معلمة رئيسية + متعاونات + موعد نهائي للتقرير. التنبيهات والمهام تُنشأ تلقائيًا في قاعدة البيانات.
import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { unwrap } from '@/lib/errors';
import { useProfiles } from '@/hooks/useLookups';
import { Button, Field, Input, Select, Textarea } from './ui/ui';
import { Modal } from './ui/Modal';
import { useToast } from './ui/Toast';
import { plainText } from '@/lib/sanitize';

export function AssignModal({ open, onClose, programId, programTitle }: { open: boolean; onClose: () => void; programId: string; programTitle: string }) {
  const teachers = useProfiles(['teacher', 'coordinator']);
  const toast = useToast();
  const qc = useQueryClient();
  const current = useQuery({
    queryKey: ['assignment', programId], enabled: open,
    queryFn: async () => {
      const [a, c] = await Promise.all([
        supabase.from('program_assignments').select('*').eq('program_id', programId).maybeSingle(),
        supabase.from('program_collaborators').select('teacher_id, status').eq('program_id', programId),
      ]);
      return { a: unwrap(a) as { lead_teacher_id: string; due_date: string | null; notes: string | null } | null, c: (unwrap(c) as { teacher_id: string; status: string }[]) };
    },
  });
  const [lead, setLead] = useState('');
  const [collabs, setCollabs] = useState<string[]>([]);
  const [due, setDue] = useState('');
  const [notes, setNotes] = useState('');
  useEffect(() => {
    if (!current.data) return;
    setLead(current.data.a?.lead_teacher_id ?? '');
    setDue(current.data.a?.due_date ?? '');
    setNotes(current.data.a?.notes ?? '');
    setCollabs(current.data.c.filter((x) => x.status === 'active').map((x) => x.teacher_id));
  }, [current.data]);

  const save = useMutation({
    mutationFn: async () => {
      if (!lead) throw new Error('اختاري المعلمة المنفذة');
      unwrap(await supabase.from('program_assignments').upsert({ program_id: programId, lead_teacher_id: lead, due_date: due || null, notes: plainText(notes) || null, status: 'active' }, { onConflict: 'program_id' }));
      const wanted = collabs.filter((c) => c !== lead);
      const existing = current.data?.c ?? [];
      const toRemove = existing.filter((e) => e.status === 'active' && !wanted.includes(e.teacher_id)).map((e) => e.teacher_id);
      const toReactivate = existing.filter((e) => e.status !== 'active' && wanted.includes(e.teacher_id)).map((e) => e.teacher_id);
      const toInsert = wanted.filter((w) => !existing.some((e) => e.teacher_id === w));
      if (toRemove.length) unwrap(await supabase.from('program_collaborators').update({ status: 'removed' }).eq('program_id', programId).in('teacher_id', toRemove));
      if (toReactivate.length) unwrap(await supabase.from('program_collaborators').update({ status: 'active' }).eq('program_id', programId).in('teacher_id', toReactivate));
      if (toInsert.length) unwrap(await supabase.from('program_collaborators').insert(toInsert.map((t) => ({ program_id: programId, teacher_id: t }))));
    },
    onSuccess: () => {
      toast.success('تم الإسناد وإرسال التنبيهات للمعلمات');
      ['programs', 'program', 'assignment', 'dashboard'].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
      onClose();
    },
    onError: (e) => toast.error(e),
  });

  return (
    <Modal open={open} onClose={onClose} title={`إسناد: ${programTitle}`} footer={<>
      <Button variant="secondary" onClick={onClose}>إلغاء</Button>
      <Button loading={save.isPending} onClick={() => save.mutate()}>حفظ الإسناد</Button>
    </>}>
      <div className="space-y-4">
        <Field label="المعلمة المنفذة (الرئيسية)" required>
          {(p) => <Select {...p} value={lead} onChange={(e) => setLead(e.target.value)}><option value="">— اختاري —</option>{teachers.data?.map((t) => <option key={t.id} value={t.id}>{t.full_name}{t.specialty ? ` — ${t.specialty}` : ''}</option>)}</Select>}
        </Field>
        <fieldset>
          <legend className="mb-1.5 text-sm font-semibold text-stone-700">المعلمات المتعاونات</legend>
          <div className="grid max-h-56 gap-1.5 overflow-y-auto rounded-xl bg-sand-50 p-3 sm:grid-cols-2">
            {teachers.data?.filter((t) => t.id !== lead).map((t) => (
              <label key={t.id} className="flex items-center gap-2 text-sm">
                <input type="checkbox" className="accent-brand-700" checked={collabs.includes(t.id)} onChange={(e) => setCollabs((c) => e.target.checked ? [...c, t.id] : c.filter((x) => x !== t.id))} />
                {t.full_name}
              </label>
            ))}
          </div>
        </fieldset>
        <Field label="الموعد النهائي لرفع التقرير">{(p) => <Input {...p} type="date" value={due} onChange={(e) => setDue(e.target.value)} />}</Field>
        <Field label="ملاحظات للمعلمة">{(p) => <Textarea {...p} value={notes} maxLength={1000} onChange={(e) => setNotes(e.target.value)} />}</Field>
      </div>
    </Modal>
  );
}
