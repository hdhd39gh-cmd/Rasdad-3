import { describe, expect, it } from 'vitest';
import { programSchema, reportSubmitSchema, reportDraftSchema, userSchema, codeSchema, setupSchema, linesToArray, emptyToNull } from '@/lib/validation';

describe('التحقق من نموذج البرنامج', () => {
  it('يقبل برنامجًا صحيحًا', () => {
    expect(programSchema.safeParse({ title: 'اليوم الوطني', program_type: 'occasion', grades: ['1'], reference_url: 'https://ien.edu.sa/x' }).success).toBe(true);
  });
  it('يرفض العنوان القصير والرابط غير الآمن', () => {
    const r = programSchema.safeParse({ title: 'ab', program_type: 'program', reference_url: 'javascript:alert(1)' });
    expect(r.success).toBe(false);
    const paths = r.error!.issues.map((i) => i.path[0]);
    expect(paths).toContain('title');
    expect(paths).toContain('reference_url');
  });
  it('يرفض روابط http غير المشفرة', () => {
    expect(programSchema.safeParse({ title: 'برنامج', program_type: 'program', reference_url: 'http://x.com' }).success).toBe(false);
  });
  it('يرفض تاريخ نهاية قبل البداية', () => {
    const r = programSchema.safeParse({ title: 'برنامج', program_type: 'program', start_date: '2026-10-10', end_date: '2026-10-01' });
    expect(r.success).toBe(false);
  });
  it('يرفض نوع برنامج غير معروف', () => {
    expect(programSchema.safeParse({ title: 'برنامج', program_type: 'hack' }).success).toBe(false);
  });
});

describe('التحقق من التقرير', () => {
  it('المسودة تقبل الحقول الناقصة', () => {
    expect(reportDraftSchema.safeParse({ results: '' }).success).toBe(true);
  });
  it('الإرسال يتطلب الحقول الأساسية والإقرار', () => {
    const r = reportSubmitSchema.safeParse({ declaration: false });
    expect(r.success).toBe(false);
    const paths = r.error!.issues.map((i) => i.path[0]);
    expect(paths).toEqual(expect.arrayContaining(['executed_on', 'steps', 'results', 'actual_beneficiaries', 'declaration']));
  });
  it('الإرسال ينجح عند اكتمال البيانات', () => {
    expect(reportSubmitSchema.safeParse({ executed_on: '2026-10-01', steps: 'خطوات التنفيذ كاملة', results: 'نتائج جيدة', actual_beneficiaries: '120', declaration: true }).success).toBe(true);
  });
  it('يرفض نسب خارج النطاق ورضا خارج 1-5', () => {
    expect(reportDraftSchema.safeParse({ goals_achievement_pct: 150 }).success).toBe(false);
    expect(reportDraftSchema.safeParse({ satisfaction: 6 }).success).toBe(false);
    expect(reportDraftSchema.safeParse({ pre_score: -1 }).success).toBe(false);
  });
});

describe('التحقق من المستخدمات والرموز', () => {
  it('المعلمة لا تحتاج بريدًا', () => {
    expect(userSchema.safeParse({ full_name: 'نورة أحمد', role: 'teacher' }).success).toBe(true);
  });
  it('الأدوار الإدارية تتطلب بريدًا وكلمة مرور', () => {
    expect(userSchema.safeParse({ full_name: 'سارة', role: 'coordinator' }).success).toBe(false);
    expect(userSchema.safeParse({ full_name: 'سارة', role: 'coordinator', email: 's@x.org', password: 'Abcdefgh12' }).success).toBe(true);
  });
  it('يوحد صيغة رمز الدخول ويرفض المحارف الملتبسة', () => {
    expect(codeSchema.parse({ code: 'abcd-efgh-jkmn' }).code).toBe('ABCDEFGHJKMN');
    expect(codeSchema.safeParse({ code: 'ABCD-EFGH-JK0O' }).success).toBe(false);
  });
  it('كلمة مرور الإعداد قوية ومتطابقة', () => {
    const base = { setup_token: 'x'.repeat(40), full_name: 'المديرة', school_name: 'مدرسة', email: 'a@b.org' };
    expect(setupSchema.safeParse({ ...base, password: 'short', confirm: 'short' }).success).toBe(false);
    expect(setupSchema.safeParse({ ...base, password: 'Password123', confirm: 'Password124' }).success).toBe(false);
    expect(setupSchema.safeParse({ ...base, password: 'Password123', confirm: 'Password123' }).success).toBe(true);
  });
});

describe('أدوات التحويل', () => {
  it('يحول الأسطر لمصفوفة نظيفة', () => {
    expect(linesToArray('هدف 1\n\n  هدف 2  \n')).toEqual(['هدف 1', 'هدف 2']);
  });
  it('يحول الفارغ إلى null', () => {
    expect(emptyToNull({ a: '', b: 'x', c: undefined })).toEqual({ a: null, b: 'x', c: null });
  });
});
