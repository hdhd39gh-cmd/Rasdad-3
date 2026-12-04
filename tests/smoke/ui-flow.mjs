// اختبار المتصفح الكامل على خادم يعمل متصل بـ Supabase (بدون محاكاة) — قاعدة بيانات فارغة بعد db reset
// الاستخدام: BASE=http://localhost:3000 node tests/smoke/ui-flow.mjs
import { chromium } from '@playwright/test';
const BASE = process.env.BASE ?? 'http://localhost:3000';
const b = await chromium.launch(process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {});
const page = await (await b.newContext({ locale: 'ar-SA' })).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(`pageerror ${page.url()}: ${e.message.slice(0, 150)}`));
page.on('console', (m) => { if (m.type() === 'error' && !/status of 401/.test(m.text())) errors.push(`console ${page.url()}: ${m.text().slice(0, 150)}`); });
page.on('response', (r) => { if (r.status() >= 400) errors.push(`${r.status()} ${r.request().method()} ${r.url().replace(/^https?:\/\/[^/]+/, '').slice(0, 120)}`); });
const step = (s) => console.log('✓', s);
const fail = (s) => { console.log('✗', s); process.exitCode = 1; };

await page.goto(BASE + '/login');
await page.waitForURL(/\/setup$/); step('أول زيارة تحوّل لتسجيل مسؤولة المنصة');
await page.getByLabel(/اسم المدرسة/).fill('المدرسة الابتدائية الثانية والعشرون');
await page.getByLabel(/الاسم الكامل/).fill('هند المديرة');
await page.getByLabel(/رقم الهوية/).fill('1023456780');
await page.getByLabel(/^كلمة المرور/).fill('Pass1234');
await page.getByLabel(/تأكيد كلمة المرور/).fill('Pass1234');
await page.getByRole('button', { name: 'تسجيل والدخول' }).click();
await page.getByRole('heading', { name: /مرحبًا هند المديرة/ }).waitFor(); step('سجلت المديرة ودخلت للرئيسية');

const pages = ['/', '/kpis', '/plans', '/programs', '/assignments', '/my-tasks', '/reports', '/reviews', '/teachers', '/evidence', '/impact', '/indicators', '/calendar', '/statistics', '/users', '/signatures', '/audit', '/settings'];
for (const p of pages) { await page.goto(BASE + p); await page.waitForLoadState('networkidle'); await page.waitForTimeout(250); if (await page.getByText('حدث خطأ أثناء عرض الصفحة').count()) errors.push('render error ' + p); }
step(`فتحت كل الصفحات (${pages.length})`);

await page.goto(BASE + '/users');
await page.getByRole('button', { name: 'إضافة مستخدمة' }).click();
await page.getByLabel(/الاسم الكامل/).fill('نورة المعلمة');
await page.getByLabel(/رقم الهوية/).fill('1099999991');
await page.getByRole('button', { name: 'إضافة وإنشاء رمز التفعيل' }).click();
const code = (await page.locator('p.font-mono').first().innerText()).trim();
step('أضافت معلمة وظهر رمز التفعيل ' + code);
await page.keyboard.press('Escape');
await page.getByText('بانتظار التفعيل').first().waitFor(); step('حالة المعلمة: بانتظار التفعيل');

await page.goto(BASE + '/assignments');
await page.getByRole('button', { name: 'إسناد' }).first().click();
await page.getByLabel(/المعلمة المنفذة/).selectOption({ label: 'نورة المعلمة' });
await page.getByRole('button', { name: 'حفظ الإسناد' }).click();
await page.getByText('تم الإسناد').waitFor(); step('أسندت برنامجًا للمعلمة');

await page.goto(BASE + '/users');
await page.getByRole('button', { name: 'تسجيل الخروج' }).click();
await page.getByRole('tab', { name: 'تفعيل الحساب' }).click();
await page.getByLabel(/رقم الهوية/).fill('1099999991');
await page.getByLabel(/رمز التفعيل/).fill(code.toLowerCase());
await page.getByLabel(/كلمة المرور الجديدة/).fill('Noura2026');
await page.getByLabel(/تأكيد كلمة المرور/).fill('Noura2026');
await page.getByRole('button', { name: 'تفعيل والدخول' }).click();
await page.getByRole('heading', { name: 'مهامي وبرامجي' }).waitFor(); step('فعّلت المعلمة حسابها ووصلت لمهامها (وليس لصفحة المديرة السابقة)');
await page.getByRole('button', { name: /بدء التقرير/ }).first().click();
await page.getByLabel(/وصف خطوات التنفيذ/).fill('إذاعة صباحية ثم مسابقات وطنية للطالبات');
await page.getByRole('button', { name: 'حفظ مسودة' }).click();
await page.getByText('تم حفظ المسودة').waitFor(); step('بدأت التقرير وحفظت مسودة');
await page.goto(BASE + '/users'); await page.waitForTimeout(600);
if (await page.getByText('لا تملكين صلاحية الوصول').count()) step('المعلمة لا تصل لإدارة المستخدمين'); else fail('المعلمة وصلت لإدارة المستخدمين');
await page.getByRole('button', { name: 'تسجيل الخروج' }).click();
await page.getByLabel(/رقم الهوية/).fill('1099999991');
await page.getByLabel(/كلمة المرور/).fill('Noura2026');
await page.getByRole('button', { name: 'دخول', exact: true }).click();
await page.getByRole('heading', { name: 'مهامي وبرامجي' }).waitFor(); step('دخلت المعلمة لاحقًا برقم الهوية وكلمة المرور');
if (errors.length) { fail('أخطاء:\n' + [...new Set(errors)].join('\n')); } else step('لا أخطاء في أي صفحة أو طلب');
await b.close();
