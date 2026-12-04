// اختبارات واجهة: RTL، قابلية الوصول، رسائل الخطأ، انقطاع الشبكة، الحالات الفارغة
import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { Field, Input, StatusBadge, ProgressBar, EmptyState } from '@/components/ui/ui';
import { DataTable } from '@/components/ui/DataTable';
import { NetworkBanner } from '@/components/ui/NetworkBanner';
import { ConfirmDialog } from '@/components/ui/Modal';
import { ToastProvider, useToast } from '@/components/ui/Toast';
import { ConfigMissing } from '@/pages/ConfigMissing';
import { visibleNav, NAV } from '@/components/layout/nav';

describe('مكونات الواجهة', () => {
  it('الحقل يربط رسالة الخطأ بالمدخل (aria)', () => {
    render(<Field label="اسم البرنامج" error="اسم البرنامج مطلوب" required>{(p) => <Input {...p} />}</Field>);
    const input = screen.getByLabelText(/اسم البرنامج/);
    expect(input).toHaveProperty('ariaInvalid', 'true');
    const msg = screen.getByRole('alert');
    expect(msg.textContent).toBe('اسم البرنامج مطلوب');
    expect(input.getAttribute('aria-describedby')).toBe(msg.id);
  });
  it('شارة الحالة بالعربية ومخصصة', () => {
    render(<><StatusBadge status="under_review" /><StatusBadge status="approved" labels={{ approved: 'معتمد نهائيًا' }} /></>);
    expect(screen.getByText('تحت المراجعة')).toBeTruthy();
    expect(screen.getByText('معتمد نهائيًا')).toBeTruthy();
  });
  it('شريط التقدم قابل للوصول ومحصور 0-100', () => {
    render(<ProgressBar value={140} label="الإنجاز" />);
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('100');
  });
  it('الجدول يعرض حالة فارغة وحالة خطأ مع إعادة المحاولة', () => {
    const retry = vi.fn();
    const { rerender } = render(<DataTable columns={[]} rows={[]} />);
    expect(screen.getByText('لا توجد بيانات')).toBeTruthy();
    rerender(<DataTable columns={[]} rows={undefined} error="تعذر الاتصال" onRetry={retry} />);
    fireEvent.click(screen.getByText('إعادة المحاولة'));
    expect(retry).toHaveBeenCalled();
  });
  it('الجدول قابل للفرز بلوحة المفاتيح', () => {
    const onSort = vi.fn();
    render(<DataTable columns={[{ key: 'title', header: 'البرنامج', sortable: true, render: (r: { id: string; title: string }) => r.title }]} rows={[{ id: '1', title: 'أ' }]} sort={{ key: 'title', asc: true }} onSort={onSort} />);
    fireEvent.click(screen.getByRole('button', { name: /البرنامج/ }));
    expect(onSort).toHaveBeenCalledWith({ key: 'title', asc: false });
    expect(screen.getByRole('columnheader').getAttribute('aria-sort')).toBe('ascending');
  });
  it('الحالة الفارغة', () => {
    render(<EmptyState title="لا توجد برامج" description="أضيفي برنامجًا" />);
    expect(screen.getByRole('heading', { name: 'لا توجد برامج' })).toBeTruthy();
  });
});

describe('انقطاع الشبكة', () => {
  it('يظهر شريط التنبيه عند فقد الاتصال ويختفي عند عودته', () => {
    const spy = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    render(<NetworkBanner />);
    expect(screen.getByRole('alert').textContent).toContain('لا يوجد اتصال');
    spy.mockReturnValue(true);
    act(() => { window.dispatchEvent(new Event('online')); });
    expect(screen.queryByRole('alert')).toBeNull();
    spy.mockRestore();
  });
  it('رسالة خطأ عربية في التنبيهات المنبثقة', () => {
    function Trigger() { const t = useToast(); return <button onClick={() => t.error(new TypeError('Failed to fetch'))}>go</button>; }
    render(<ToastProvider><Trigger /></ToastProvider>);
    fireEvent.click(screen.getByText('go'));
    expect(screen.getByRole('alert').textContent).toContain('تعذر الاتصال بالخادم');
  });
});

describe('حوار التأكيد', () => {
  it('يتطلب سببًا عند الإعادة للتعديل', () => {
    const onConfirm = vi.fn();
    render(<ConfirmDialog open onClose={() => undefined} onConfirm={onConfirm} title="إعادة" reason="required" confirmLabel="إعادة للتعديل" />);
    const btn = screen.getByRole('button', { name: 'إعادة للتعديل' }) as HTMLButtonElement;
    expect(btn.disabled).toBe(true);
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'أضيفي صور الشواهد' } });
    expect(btn.disabled).toBe(false);
    fireEvent.click(btn);
    expect(onConfirm).toHaveBeenCalledWith('أضيفي صور الشواهد');
    expect(screen.getByRole('dialog').getAttribute('dir')).toBe('rtl');
  });
});

describe('RTL والقائمة حسب الدور', () => {
  it('صفحة الإعداد الناقص باتجاه RTL', () => {
    const { container } = render(<ConfigMissing />);
    expect(container.firstElementChild!.getAttribute('dir')).toBe('rtl');
  });
  it('القائمة الجانبية تضم 18 عنصرًا وتُصفّى حسب الصلاحيات', () => {
    expect(NAV).toHaveLength(18);
    const teacher = visibleNav('teacher', () => false).map((n) => n.to);
    expect(teacher).toEqual(expect.arrayContaining(['/', '/my-tasks', '/reports', '/calendar']));
    expect(teacher).not.toEqual(expect.arrayContaining(['/users']));
    expect(teacher).not.toContain('/settings');
    expect(teacher).not.toContain('/assignments');
    const owner = visibleNav('owner', () => true);
    expect(owner).toHaveLength(18);
  });
});
