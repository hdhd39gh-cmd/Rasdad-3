// اختبارات الواجهة: RTL، الجوال، الدخول برقم الهوية، تفعيل الحساب، التسجيل الأول، انقطاع الشبكة، طباعة A4 وPDF
import { expect, test, type Page } from '@playwright/test';
import { mockSupabase, OWNER } from './mock';

async function noHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
}

const OWNER_PERMS = ['users.manage', 'settings.manage', 'stats.read_all', 'audit.read', 'programs.assign', 'reports.approve_final', 'reports.review', 'signatures.manage', 'codes.manage', 'backup.export'];

async function loginAsOwner(page: Page) {
  await mockSupabase(page, { who: OWNER, perms: OWNER_PERMS });
  await page.goto('/login');
  await page.getByLabel(/رقم الهوية/).fill('1023456780');
  await page.getByLabel(/كلمة المرور/).fill('Pass1234');
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.getByRole('heading', { name: /مرحبًا المديرة هند/ })).toBeVisible();
}

test('صفحة الدخول عربية RTL وتعمل بلوحة المفاتيح ودون تمرير أفقي', async ({ page }) => {
  await mockSupabase(page);
  await page.goto('/login');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
  await expect(page.getByRole('heading', { name: 'تسجيل الدخول' })).toBeVisible();
  await expect(page.getByText('المدرسة الابتدائية التجريبية').filter({ visible: true }).first()).toBeVisible();
  await page.getByLabel(/رقم الهوية/).focus();
  await page.keyboard.press('Tab');
  await expect(page.getByLabel(/كلمة المرور/)).toBeFocused();
  await noHorizontalScroll(page);
});

test('رسالة خطأ عربية عند فشل الدخول، والتحقق من رقم الهوية', async ({ page }) => {
  await mockSupabase(page, { loginFails: true });
  await page.goto('/login');
  await page.getByLabel(/رقم الهوية/).fill('123');
  await page.getByLabel(/كلمة المرور/).fill('x');
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.getByText('رقم الهوية 10 أرقام ويبدأ بـ 1 أو 2')).toBeVisible();
  await page.getByLabel(/رقم الهوية/).fill('1023456789');
  await page.getByLabel(/كلمة المرور/).fill('wrong-password');
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'غير صحيحة' })).toBeVisible();
});

test('تفعيل الحساب برقم الهوية والرمز ثم الدخول لصفحة المعلمة', async ({ page }) => {
  await mockSupabase(page);
  await page.goto('/login#activate');
  await expect(page.getByRole('heading', { name: 'تفعيل الحساب' })).toBeVisible();
  await page.getByLabel(/رقم الهوية/).fill('1023456789');
  await page.getByLabel(/رمز التفعيل/).fill('abcd-efgh');
  await page.getByLabel(/كلمة المرور الجديدة/).fill('Pass1234');
  await page.getByLabel(/تأكيد كلمة المرور/).fill('Pass1234');
  await page.getByRole('button', { name: 'تفعيل والدخول' }).click();
  await expect(page).toHaveURL(/\/my-tasks$/);
  await expect(page.getByRole('heading', { name: 'مهامي وبرامجي' })).toBeVisible();
  await expect(page.getByText('اليوم الوطني السعودي').first()).toBeVisible();
  await expect(page.getByRole('link', { name: /التقرير المعتمد/ })).toBeVisible();
  await noHorizontalScroll(page);
});

test('أول تشغيل: صفحة الدخول تحوّل لتسجيل مسؤولة المنصة', async ({ page }) => {
  await mockSupabase(page, { firstRun: true });
  await page.goto('/login');
  await expect(page).toHaveURL(/\/setup$/);
  await expect(page.getByRole('heading', { name: 'تسجيل مسؤولة المنصة' })).toBeVisible();
  await expect(page.getByLabel(/رقم الهوية/)).toBeVisible();
  await expect(page.getByLabel(/الصفة/)).toBeVisible();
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
  await mockSupabase(page, { firstRun: true });
  await page.route('**/assets/SetupPage-*.js', async (route) => { await context.setOffline(true); await route.abort('internetdisconnected'); }, { times: 1 });
  await page.goto('/setup');
  await expect(page.getByText(/لا يوجد اتصال بالإنترنت/)).toBeVisible();
  await context.setOffline(false);
  await expect(page.getByRole('heading', { name: 'تسجيل مسؤولة المنصة' })).toBeVisible();
  await expect(page.getByText('حدث خطأ أثناء عرض الصفحة')).toHaveCount(0);
});

test('لوحة المديرة: القائمة الكاملة والإحصاءات', async ({ page, isMobile }) => {
  test.skip(isMobile, 'القائمة الجانبية الكاملة على الحاسوب');
  await loginAsOwner(page);
  const nav = page.getByRole('navigation', { name: 'القائمة الرئيسية' });
  await expect(nav.getByRole('link')).toHaveCount(18);
  await expect(page.getByText('نسبة الإنجاز العامة').first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'تغيير كلمة المرور' })).toBeVisible();
});

test('التقرير الرسمي: طباعة A4 وPDF مع التوقيعات ورمز التحقق', async ({ page, browserName, isMobile }) => {
  test.skip(browserName !== 'chromium' || isMobile, 'توليد PDF عبر Chromium على الحاسوب');
  await loginAsOwner(page);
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
  const avoid = await page.locator('[data-pdf-block]').first().evaluate((el) => getComputedStyle(el).breakInside);
  expect(avoid).toBe('avoid');
});
