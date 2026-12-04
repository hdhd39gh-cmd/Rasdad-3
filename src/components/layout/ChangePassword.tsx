// تغيير كلمة المرور للمستخدمة المسجلة (من رأس الصفحة)
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { KeyRound } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { changePasswordSchema } from '@/lib/validation';
import { Button, Field, Input } from '@/components/ui/ui';
import { Modal } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/Toast';

type F = z.input<typeof changePasswordSchema>;

export function ChangePassword() {
  const [open, setOpen] = useState(false);
  const toast = useToast();
  const form = useForm<F>({ resolver: zodResolver(changePasswordSchema) });
  const e = form.formState.errors;
  async function save(v: F) {
    const { error } = await supabase.auth.updateUser({ password: v.password });
    if (error) { toast.error(/same|different/i.test(error.message) ? 'اختاري كلمة مرور مختلفة عن الحالية' : error); return; }
    toast.success('تم تغيير كلمة المرور');
    form.reset();
    setOpen(false);
  }
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="rounded-lg p-2 text-stone-500 hover:bg-brand-50 hover:text-brand-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500" aria-label="تغيير كلمة المرور" title="تغيير كلمة المرور">
        <KeyRound className="size-5" />
      </button>
      <Modal open={open} onClose={() => setOpen(false)} title="تغيير كلمة المرور" size="sm" footer={<>
        <Button variant="secondary" onClick={() => setOpen(false)}>إلغاء</Button>
        <Button loading={form.formState.isSubmitting} onClick={form.handleSubmit(save)}>حفظ</Button>
      </>}>
        <form className="space-y-3" onSubmit={(ev) => ev.preventDefault()} noValidate>
          <Field label="كلمة المرور الجديدة" hint="8 أحرف على الأقل وتحتوي حرفًا ورقمًا" error={e.password?.message} required>{(p) => <Input {...p} type="password" dir="ltr" autoComplete="new-password" {...form.register('password')} />}</Field>
          <Field label="تأكيد كلمة المرور" error={e.confirm?.message} required>{(p) => <Input {...p} type="password" dir="ltr" autoComplete="new-password" {...form.register('confirm')} />}</Field>
        </form>
      </Modal>
    </>
  );
}
