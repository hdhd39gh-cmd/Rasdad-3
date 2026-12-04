import { describe, expect, it } from 'vitest';
import { mapProgramRows, mapUserRows, mapIndicatorRows } from '@/lib/importers';
import { diffSnapshots } from '@/lib/diff';
import { safeUrl, plainText, safeInternalPath } from '@/lib/sanitize';
import { toArabicError, AppError } from '@/lib/errors';
import { formatHijri, formatGregorian, daysUntil, toISODate, parseDate } from '@/lib/dates';
import { statusLabel } from '@/lib/constants';
import type { Field } from '@/lib/types';

const fields: Field[] = [{ id: 'f1', name: 'المجال الوطني', color: '#000000', description: null, sort_order: 1, status: 'active' }];

describe('استيراد Excel', () => {
  it('يحول صفوف البرامج ويربط المجال ويتحقق من الروابط والتواريخ', () => {
    const r = mapProgramRows([
      { title: 'اليوم الوطني', program_type: 'مناسبة', field: 'المجال الوطني', grades: '1، 2, 9', start_date: '23/09/2026', reference_url: 'https://ien.edu.sa', priority: 'عالية', impact_tool: 'استبانة' },
      { title: 'ب', program_type: '' },
      { title: 'برنامج رابط خطر', reference_url: 'javascript:alert(1)' },
      { title: '<b>برنامج</b> منظف' },
    ], fields);
    expect(r.valid).toHaveLength(2);
    expect(r.valid[0]).toMatchObject({ program_type: 'occasion', field_id: 'f1', grades: ['1', '2'], start_date: '2026-09-23', priority: 'high', impact_tool: 'survey' });
    expect(r.valid[1].title).toBe('برنامج منظف');
    expect(r.errors.map((e) => e.row)).toEqual([3, 4]);
  });
  it('يستورد المستخدمات برقم الهوية والصلاحية ويرفض المالك والمكرر', () => {
    const r = mapUserRows([
      { full_name: 'نورة محمد', national_id: '1023456789', role: 'معلمة', phone: '0501234567' },
      { full_name: 'سارة علي', national_id: '٢٠٢٣٤٥٦٧٨٩', role: 'رائدة النشاط' },
      { full_name: 'هند', national_id: '1111111111', role: 'مديرة المدرسة' },
      { full_name: 'ريم', national_id: '1023456789' },
      { full_name: 'منى', national_id: '123' },
    ]);
    expect(r.valid).toHaveLength(2);
    expect(r.valid[0]).toMatchObject({ role: 'teacher', national_id: '1023456789', phone: '0501234567' });
    expect(r.valid[1]).toMatchObject({ role: 'coordinator', national_id: '2023456789' });
    expect(r.errors.map((e) => e.row)).toEqual([4, 5, 6]);
  });
  it('يستورد المؤشرات بالحقول المطلوبة', () => {
    const r = mapIndicatorRows([{ number: '1.1', domain: 'التعليم', text: 'نص المؤشر' }, { number: '', domain: 'x', text: 'y' }]);
    expect(r.valid).toHaveLength(1);
    expect(r.errors[0].row).toBe(3);
  });
});

describe('مقارنة النسخ', () => {
  it('يظهر الحقول المتغيرة فقط', () => {
    const d = diffSnapshots({ results: 'أ', steps: 'خ', attachments: [{ id: '1' }] }, { results: 'ب', steps: 'خ', attachments: [{ id: '1' }, { id: '2' }] });
    expect(d.map((x) => x.key)).toEqual(['results', 'attachments']);
    expect(d[0]).toMatchObject({ before: 'أ', after: 'ب', label: 'النتائج' });
  });
});

describe('الحماية من XSS', () => {
  it('يقبل https فقط', () => {
    expect(safeUrl('https://ien.edu.sa/a')).toBe('https://ien.edu.sa/a');
    expect(safeUrl('javascript:alert(1)')).toBeNull();
    expect(safeUrl('data:text/html,x')).toBeNull();
    expect(safeUrl('http://x.com')).toBeNull();
  });
  it('يزيل وسوم HTML', () => {
    expect(plainText('<img src=x onerror=alert(1)>نص <b>آمن</b>')).toBe('نص آمن');
  });
  it('يقبل مسارات داخلية فقط', () => {
    expect(safeInternalPath('/reports/abc')).toBe('/reports/abc');
    expect(safeInternalPath('//evil.com')).toBeNull();
    expect(safeInternalPath('https://evil.com')).toBeNull();
    expect(safeInternalPath('/x"><script>')).toBeNull();
  });
});

describe('رسائل الأخطاء العربية', () => {
  it('تحول رموز قاعدة البيانات', () => {
    expect(toArabicError({ code: '42501', message: 'permission denied' })).toContain('صلاحية');
    expect(toArabicError({ code: '23505', message: 'duplicate' })).toContain('مكررة');
    expect(toArabicError({ message: 'new row violates row-level security policy' })).toContain('صلاحية');
  });
  it('تعرض رسائل الخادم العربية كما هي', () => {
    expect(toArabicError({ message: 'يجب الإقرار بصحة البيانات قبل الإرسال' })).toBe('يجب الإقرار بصحة البيانات قبل الإرسال');
    expect(toArabicError(new AppError('رسالة مخصصة'))).toBe('رسالة مخصصة');
  });
  it('تميز انقطاع الشبكة', () => {
    expect(toArabicError(new TypeError('Failed to fetch'))).toContain('الاتصال');
  });
  it('لا تكشف تفاصيل تقنية', () => {
    expect(toArabicError(new Error('relation "x" does not exist at line 3'))).toBe('تعذر إكمال العملية، حاولي مرة أخرى');
  });
});

describe('التواريخ', () => {
  it('ميلادي وهجري', () => {
    expect(formatGregorian('2026-09-23')).toMatch(/2026/);
    expect(formatHijri('2026-09-23')).toMatch(/1448/);
    expect(formatGregorian(null)).toBe('—');
  });
  it('لا انزياح في المنطقة الزمنية', () => {
    expect(toISODate(parseDate('2026-01-01')!)).toBe('2026-01-01');
    const t = new Date(); t.setDate(t.getDate() + 3);
    expect(daysUntil(toISODate(t))).toBe(3);
  });
  it('مسميات الحالات القابلة للتخصيص', () => {
    expect(statusLabel('returned')).toBe('معاد للتعديل');
    expect(statusLabel('approved', { approved: 'معتمد نهائيًا' })).toBe('معتمد نهائيًا');
    expect(statusLabel(null)).toBe('لم يبدأ');
  });
});
