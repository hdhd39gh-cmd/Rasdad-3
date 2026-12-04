// اختبارات الواجهة: RTL، الجوال، دخول المعلمة بالرابط، رسائل الخطأ، انقطاع الشبكة، طباعة A4 وPDF
import { expect, test, type Page } from '@playwright/test';
import { mockSupabase, OWNER } from './mock';

async function noHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
}

test('صفحة الدخول عربية RTL وتعمل بلوحة المفاتيح ودون تمرير أفقي', async ({ page }) => {
  await mockSupabase(page);
  await page.goto('/login');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
  await expect(page.getByRole('heading', { name: 'تسجيل الدخول' })).toBeVisible();
  await expect(page.getByText('المدرسة الابتدائية التجريبية').filter({ visible: true }).first()).toBeVisible();
  await page.getByLabel(/البريد الإلكتروني/).focus();
  await page.keyboard.press('Tab');
  await expect(page.getByLabel(/كلمة المرور/)).toBeFocused();
  await noHorizontalScroll(page);
});

test('رسالة خطأ عربية عند فشل الدخول، والتحقق في الواجهة', async ({ page }) => {
  await mockSupabase(page, { loginFails: true });
  await page.goto('/login');
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.getByText('أدخلي بريدًا صحيحًا')).toBeVisible();
  await page.getByLabel(/البريد الإلكتروني/).fill('a@b.org');
  await page.getByLabel(/كلمة المرور/).fill('wrong-password');
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'غير صحيحة' })).toBeVisible();
});

test('الرابط الخاص للمعلمة يفتح مهامها ويحذف الرمز من الشريط', async ({ page }) => {
  await mockSupabase(page);
  await page.goto('/t#ABCD-EFGH-JKMN');
  await expect(page).toHaveURL(/\/my-tasks$/);
  expect(page.url()).not.toContain('ABCD');
  await expect(page.getByRole('heading', { name: 'مهامي وبرامجي' })).toBeVisible();
  await expect(page.getByText('اليوم الوطني السعودي').first()).toBeVisible();
  await expect(page.getByRole('link', { name: /التقرير المعتمد/ })).toBeVisible();
  await expect(page.getByRole('link', { name: /محتوى عين/ })).toHaveAttribute('target', '_blank');
  await noHorizontalScroll(page);
});

test('شريط تنبيه عند انقطاع الإنترنت', async ({ page, context }) => {
  await mockSupabase(page);
  await page.goto('/login');
  await expect(page.getByRole('heading', { name: 'تسجيل الدخول' })).toBeVisible();
  await context.setOffline(true);
  await expect(page.getByText(/لا يوجد اتصال بالإنترنت/)).toBeVisible();
  await context.setOffline(false);
  await expect(page.getByText(/لا يوجد اتصال بالإنترنت/)).toBeHidden();
});

test('فتح صفحة أثناء انقطاع الشبكة يكتمل تلقائيًا عند عودة الاتصال', async ({ page, context }) => {
  await mockSupabase(page);
  await page.route('**/assets/SetupPage-*.js', async (route) => { await context.setOffline(true); await route.abort('internetdisconnected'); }, { times: 1 });
  await page.goto('/setup');
  await expect(page.getByText(/لا يوجد اتصال بالإنترنت/)).toBeVisible();
  await context.setOffline(false);
  await expect(page.getByRole('heading', { name: 'إعداد المنصة لأول مرة' })).toBeVisible();
  await expect(page.getByText('حدث خطأ أثناء عرض الصفحة')).toHaveCount(0);
});

test('لوحة المديرة: القائمة الكاملة والإحصاءات', async ({ page, isMobile }) => {
  test.skip(isMobile, 'القائمة الجانبية الكاملة على الحاسوب');
  await mockSupabase(page, { who: OWNER, perms: ['users.manage', 'settings.manage', 'stats.read_all', 'audit.read', 'programs.assign', 'reports.approve_final', 'signatures.manage', 'codes.manage', 'backup.export'] });
  await page.goto('/login');
  await page.getByLabel(/البريد الإلكتروني/).fill('owner@school.org');
  await page.getByLabel(/كلمة المرور/).fill('Password123');
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.getByRole('heading', { name: /مرحبًا المديرة هند/ })).toBeVisible();
  const nav = page.getByRole('navigation', { name: 'القائمة الرئيسية' });
  await expect(nav.getByRole('link')).toHaveCount(18);
  await expect(page.getByText('نسبة الإنجاز العامة').first()).toBeVisible();
});

test('التقرير الرسمي: طباعة A4 وPDF مع التوقيعات ورمز التحقق', async ({ page, browserName, isMobile }) => {
  test.skip(browserName !== 'chromium' || isMobile, 'توليد PDF عبر Chromium على الحاسوب');
  await mockSupabase(page, { who: OWNER, perms: ['reports.approve_final', 'reports.review'] });
  await page.goto('/login');
  await page.getByLabel(/البريد الإلكتروني/).fill('owner@school.org');
  await page.getByLabel(/كلمة المرور/).fill('Password123');
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.getByRole('heading', { name: /مرحبًا/ })).toBeVisible();
  await page.goto('/reports/r1/official');
  await expect(page.getByRole('heading', { name: /تقرير تنفيذ برنامج: اليوم الوطني السعودي/ })).toBeVisible();
  await expect(page.getByText('رقم نسخة التقرير: 2')).toBeVisible();
  await expect(page.getByText('مديرة المدرسة', { exact: true })).toBeVisible();
  await expect(page.getByAltText('رمز QR')).toBeVisible();
  await expect(page.getByText('نسخة غير معتمدة')).toHaveCount(0);
  await page.emulateMedia({ media: 'print' });
  await expect(page.getByRole('button', { name: 'طباعة' })).toBeHidden();
  const pdf = await page.pdf({ format: 'A4', printBackground: true, preferCSSPageSize: true });
  expect(pdf.byteLength).toBeGreaterThan(10_000);
  const pages = (pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) ?? []).length;
  expect(pages).toBeGreaterThanOrEqual(1);
  expect(pages).toBeLessThanOrEqual(4);
  // العناوين والأقسام لا تنقسم: كل قسم له break-inside: avoid
  const avoid = await page.locator('[data-pdf-block]').first().evaluate((el) => getComputedStyle(el).breakInside);
  expect(avoid).toBe('avoid');
});
