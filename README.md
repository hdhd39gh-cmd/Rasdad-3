# منصة إدارة النشاط المدرسي

نظام عربي (RTL) متكامل لإدارة النشاط الطلابي في **مدرسة ابتدائية بنات واحدة**: الخطط والبرامج، إسناد البرامج للمعلمات برابط/رمز خاص، تقارير التنفيذ من الجوال مع الشواهد، المراجعة والاعتماد الإلكتروني بالتوقيع والختم، التقرير الرسمي PDF، قياس الأثر، مؤشرات التقويم الخارجي، والإحصاءات.

- **الواجهة:** React 19 + TypeScript + Vite 8 + Tailwind CSS 4 + React Hook Form + Zod + TanStack Query + Recharts + Lucide
- **الخادم:** Supabase (PostgreSQL + Auth + Storage + Edge Functions بلغة Deno)
- **الأمان:** RLS على كل جدول، وظائف حساسة في Edge Functions، رموز مخزنة كتجزئة فقط، قفل تدريجي، سجل تدقيق

---

## 1) الافتراضات المعتمدة (قابلة للتعديل)

| الافتراض | القيمة الافتراضية | مكان التعديل |
|---|---|---|
| المشروع لمدرسة واحدة في مشروع Supabase مستقل | لا يوجد `school_id` | — |
| مديرة المدرسة هي المالك الأعلى | أول حساب يُنشأ من رابط الإعداد | — |
| المعلمة تدخل برمز أو رابط خاص | 12 محرفًا، صالح 90 يومًا | الإعدادات ← الأمان |
| الإدارة والمشرفات بالبريد وكلمة المرور | 10 أحرف على الأقل | — |
| القفل بعد المحاولات الفاشلة | 5 محاولات، 15 دقيقة تتضاعف حتى 24 ساعة | الإعدادات ← الأمان |
| انتهاء الجلسة بعد عدم النشاط | 240 دقيقة | الإعدادات ← الأمان |
| حجم المرفق / الفيديو | 10 / 40 ميجابايت | الإعدادات ← الأمان والمرفقات |
| التذكير قبل موعد التقرير | 3 أيام | الإعدادات |
| المجالات والمجلدات وأنواع البرامج ومسميات الحالات | قوالب جاهزة | الإعدادات / الشواهد والمرفقات |
| التقويم | ميلادي للتخزين، والعرض ميلادي + هجري (أم القرى) | — |
| التنبيهات | داخل المنصة فقط، لا واتساب ولا بريد | تكامل مستقبلي بموافقة صريحة |
| ملف PDF | يُرسم من المتصفح (يدعم العربية بدقة)، كتلة لا تنقسم بين صفحتين | `src/lib/pdf.ts` |
| رابط بوابة عين | أي رابط `https://` يفتح في تبويب جديد | نموذج البرنامج |

---

## 2) شجرة ملفات المشروع

```
school-activity-platform/
├── index.html                     # صفحة HTML (RTL + CSP تُحقن عند البناء)
├── package.json  vite.config.ts  tsconfig*.json  vitest.config.ts  playwright.config.ts
├── render.yaml                    # نشر الواجهة على Render (Static Site + ترويسات أمان)
├── .env.example                   # متغيرات بدون أسرار
├── public/                        # الشعار، manifest، قوالب Excel للتنزيل
├── templates/                     # قوالب Excel للاستيراد (معلمات/برامج/مؤشرات)
├── scripts/generate-templates.mjs # توليد قوالب Excel
├── src/
│   ├── main.tsx  App.tsx  index.css
│   ├── auth/        AuthProvider (الجلسة، الصلاحيات، انتهاء الجلسة)، guards
│   ├── lib/         supabase, api, errors, validation (Zod), workflow, calc, files, excel, pdf, storage, dates, sanitize, importers, diff …
│   ├── hooks/       useLookups, usePrograms, useReports, useReportBundle, useOnline …
│   ├── components/  ui/ (Button, Field, Modal, Toast, DataTable, FileUploader…), layout/ (القائمة والرأس والتنبيهات), نماذج ولوحات مشتركة
│   └── pages/       31 صفحة (الأقسام الثمانية عشر + الدخول والإعداد والتحقق والاستبانة والتقرير الرسمي…)
├── supabase/
│   ├── config.toml
│   ├── migrations/  11 ملف SQL مرتبة وقابلة لإعادة التشغيل
│   ├── functions/   _shared + 8 Edge Functions
│   └── seed.sql     بيانات تجريبية غير حساسة
└── tests/
    ├── unit/        اختبارات الوحدة والواجهة (Vitest + Testing Library)
    ├── db/          اختبارات تكامل RLS وسير الاعتماد (Postgres حقيقي)
    └── e2e/         اختبارات Playwright: RTL، الجوال، الطباعة وPDF، انقطاع الشبكة
```

---

## 3) مخطط قاعدة البيانات

```mermaid
erDiagram
  roles ||--o{ role_permissions : ""
  permissions ||--o{ role_permissions : ""
  roles ||--o{ profiles : "role"
  profiles ||--o{ access_codes : "رموز الدخول (تجزئة)"
  academic_terms ||--o{ activity_plans : ""
  activity_fields ||--o{ programs : ""
  activity_plans ||--o{ programs : ""
  programs ||--|| program_assignments : "منفذة رئيسية"
  programs ||--o{ program_collaborators : "متعاونات"
  programs ||--o{ teacher_tasks : ""
  programs ||--|| execution_reports : "تقرير واحد لكل برنامج"
  execution_reports ||--o{ report_versions : "إصدارات"
  execution_reports ||--o{ report_reviews : "مراجعات"
  execution_reports ||--o{ approvals : "اعتمادات + توقيع/ختم"
  execution_reports ||--o{ attachments : "شواهد"
  programs ||--o{ impact_measurements : ""
  impact_measurements ||--o{ impact_questions : ""
  impact_measurements ||--o{ impact_responses : ""
  evaluation_indicators ||--o{ indicator_evidence : ""
  evaluation_indicators ||--o{ indicator_programs : ""
  folders ||--o{ documents : ""
  profiles ||--o{ notifications : ""
  profiles ||--o{ signatures : ""
```

جداول إضافية: `school_settings` (صف واحد)، `audit_logs`، `login_attempts`، `rate_limits`، `setup_state`.
عروض بصلاحيات المستدعي (`security_invoker`): `v_programs`، `v_reports`، `v_evidence`، `v_indicators`.
كل جدول يحتوي الحقول القياسية: `id, created_by, updated_by, created_at, updated_at, status` (حيث يناسب).

**Buckets (خاصة كلها):** `report-evidence`، `school-branding`، `signatures-stamps`، `activity-documents`. المسارات مبنية على المعرفات فقط (مثل `{report_id}/{user_id}/{random}.jpg`) والعرض بروابط موقعة صالحة 5 دقائق.

---

## 4) مسار الصلاحيات والاعتماد

```
مسودة ──إرسال──► مرسل ──بدء المراجعة──► تحت المراجعة ──► موصى بالاعتماد ──► معتمد ──► مؤرشف
                  ▲          │                         │                      │
                  └─ تعديل ◄─ معاد للتعديل (مع السبب) ◄──┴──────────────────────┘
```

- إنشاء التقرير عبر `start_report` (للمنفذة الرئيسية فقط، ويعيد نفس التقرير إن وُجد — لا تكرار).
- `submit_report` يتطلب الإقرار والحقول الأساسية، ويزيد رقم النسخة ويحفظ لقطة في `report_versions`.
- المعلمة لا تعدل التقرير إلا في «مسودة» أو «معاد للتعديل» (RLS + مشغل يمنع تغيير الحالة مباشرة).
- `return_report` يتطلب سببًا (5 أحرف+) ويرسل تنبيهًا للمعلمة.
- `recommend_report` يسجل توقيع رائدة النشاط.
- **الاعتماد النهائي** عبر Edge Function `approve-report` فقط؛ الدالة `approve_report_final` لا يستدعيها إلا `service_role` بعد التحقق من هوية المديرة وتوقيعها، وتولد رمز التحقق QR.
- الختم يظهر في PDF بعد الاعتماد النهائي فقط (قابل للإيقاف من إعدادات PDF).

### الأدوار والصلاحيات (بدون كلمات مرور)

| الصلاحية | المديرة | رائدة النشاط | المشرفة | المعلمة |
|---|:-:|:-:|:-:|:-:|
| إدارة المستخدمات والرموز والإعدادات والنسخ الاحتياطي | ✔ | | | |
| إدارة التوقيعات والختم | ✔ | توقيعها فقط | | |
| الخطط والبرامج والإسناد والمؤشرات والمجلدات | ✔ | ✔ | قراءة | برامجها فقط |
| اعتماد الخطط | ✔ | | | |
| المراجعة الأولية والتوصية والإعادة | ✔ | ✔ | | |
| ملاحظات واعتماد إشرافي | | | ✔ | |
| الاعتماد النهائي والأرشفة | ✔ | | | |
| سجل العمليات | ✔ | ✔ | | |
| الإحصاءات الكاملة | ✔ | ✔ | ✔ | برامجها |
| إنشاء التقرير وإرساله وتعديله عند الإعادة | | | | ✔ (المنفذة) |

> صلاحيات رائدة النشاط والمشرفة والمعلمة قابلة للتعديل من «المستخدمون والصلاحيات ← مصفوفة الصلاحيات». صلاحيات المالك ثابتة لحماية النظام. الحماية مطبقة في قاعدة البيانات والخادم، وليس بإخفاء الأزرار.

---

## 5) التشغيل المحلي

المتطلبات: Node.js 22+، و [Supabase CLI](https://supabase.com/docs/guides/cli) (يتطلب Docker للتشغيل المحلي).

```bash
cd school-activity-platform
npm install
supabase start                       # يشغل Postgres وAuth وStorage محليًا
supabase db reset                    # يطبق migrations + seed.sql
cp .env.example .env                 # ضعي URL و anon key الظاهرين بعد supabase start
# أسرار الوظائف محليًا:
cat > supabase/functions/.env <<'X'
ALLOWED_ORIGINS=http://localhost:5173
APP_URL=http://localhost:5173
SETUP_TOKEN=<سلسلة عشوائية 32+ حرفًا>
ACCESS_CODE_PEPPER=<سلسلة عشوائية 32+ حرفًا>
X
supabase functions serve --env-file supabase/functions/.env
npm run dev                          # http://localhost:5173
```

لتوليد سلسلة عشوائية: `openssl rand -base64 36`

> ملف `supabase/functions/.env` لا يُرفع للمستودع (مستثنى في `.gitignore`).

---

## 6) الإعداد على Supabase (الإنتاج)

1. أنشئي مشروعًا جديدًا في [supabase.com](https://supabase.com) (الخطة المجانية تكفي للبداية).
2. اربطي المشروع وطبقي الجداول:
   ```bash
   supabase login
   supabase link --project-ref <PROJECT_REF>
   supabase db push                     # يطبق كل ملفات migrations بالترتيب
   psql "<DB_CONNECTION_STRING>" -f supabase/seed.sql   # اختياري: بيانات تجريبية
   ```
3. اضبطي أسرار الوظائف (لا تضعيها في المستودع أبدًا):
   ```bash
   supabase secrets set ALLOWED_ORIGINS=https://your-app.onrender.com \
     APP_URL=https://your-app.onrender.com \
     SETUP_TOKEN=$(openssl rand -base64 36) \
     ACCESS_CODE_PEPPER=$(openssl rand -base64 36)
   ```
   احتفظي بقيمة `SETUP_TOKEN` مؤقتًا لإنشاء المديرة. **لا تغيّري `ACCESS_CODE_PEPPER`** بعد إصدار الرموز (وإلا تبطل كل الرموز).
4. انشري الوظائف:
   ```bash
   supabase functions deploy bootstrap-admin password-login code-login impact-survey --no-verify-jwt
   supabase functions deploy manage-users access-codes approve-report backup-export
   ```
5. في لوحة Supabase ← Authentication ← Providers: أوقفي **Allow new users to sign up** (التسجيل الذاتي مغلق؛ الحسابات تُنشأ من المديرة فقط).
6. Authentication ← URL Configuration: ضعي رابط الموقع في Site URL.
7. Buckets التخزين وسياساتها تُنشأ تلقائيًا من migration `0009`.

---

## 7) إنشاء المديرة الأولى

1. افتحي `https://<موقعك>/setup`
2. أدخلي `SETUP_TOKEN` واسم المدرسة واسم المديرة وبريدها وكلمة مرور قوية.
3. يُنشأ الحساب بدور «المالك» ويُغلق رابط الإعداد نهائيًا (يُرفض أي طلب لاحق).
4. يُنصح بعدها بتغيير `SETUP_TOKEN` إلى قيمة جديدة عشوائية: `supabase secrets set SETUP_TOKEN=$(openssl rand -base64 36)`.

**بعد الدخول:** ارفعي توقيعك وختم المدرسة من «التوقيع والختم»، ثم أضيفي رائدة النشاط (بريد + كلمة مرور) واستوردي المعلمات من قالب Excel، ثم أصدري رمز/رابط لكل معلمة من «المستخدمون والصلاحيات». يظهر الرمز **مرة واحدة فقط** مع رابط خاص و QR.

---

## 8) النشر على GitHub و Render

1. ارفعي المشروع على GitHub (المجلد `school-activity-platform` داخل المستودع).
2. في Render: **New ← Blueprint**، اختاري المستودع وحددي ملف `school-activity-platform/render.yaml`
   (أو **New ← Static Site** مع: Root Directory = `school-activity-platform`، Build = `npm ci && npm run build`، Publish = `dist`، وأضيفي Rewrite `/* → /index.html`).
3. أضيفي متغيرات البيئة في Render: `VITE_SUPABASE_URL` و `VITE_SUPABASE_ANON_KEY` (المفتاح العام فقط).
4. بعد أول نشر حدّثي `ALLOWED_ORIGINS` و `APP_URL` في أسرار Supabase برابط Render النهائي.
5. ملف `.github/workflows/school-activity-ci.yml` يشغل الاختبارات والبناء تلقائيًا عند كل تعديل.

> الاستضافة الثابتة على Render مجانية. Supabase المجاني يتوقف المشروع فيه بعد أسبوع من عدم الاستخدام ويحتاج إعادة تشغيل من اللوحة؛ الخطة المدفوعة تمنع ذلك وتوفر نسخًا احتياطية يومية.

---

## 9) النسخ الاحتياطي والاستعادة

- **من داخل المنصة:** الإعدادات ← النسخ الاحتياطي ← «تنزيل النسخة الاحتياطية» (JSON لكل الجداول عدا الأسرار) + تصدير Excel للبرامج والتقارير.
- **نسخة كاملة لقاعدة البيانات:**
  ```bash
  supabase db dump --linked -f backup-schema.sql
  supabase db dump --linked --data-only -f backup-data.sql
  ```
- **الملفات (الصور والتوقيعات):** من لوحة Supabase ← Storage، أو عبر سكربت باستخدام `supabase storage cp -r ss:///report-evidence ./backup/report-evidence --experimental`.
- **الاستعادة:** على مشروع جديد: `supabase db push` ثم `psql "<DB_URL>" -f backup-data.sql`، ثم أعيدي رفع الملفات بنفس المسارات، واضبطي نفس `ACCESS_CODE_PEPPER` (وإلا أعيدي إصدار رموز المعلمات).

### استعادة الحساب الإداري
- **نسيان كلمة المرور:** من لوحة Supabase ← Authentication ← Users ← اختاري الحساب ← *Send password recovery* أو *Reset password*.
- **قفل الحساب بسبب المحاولات:** ينتهي تلقائيًا، أو نفّذي في SQL Editor:
  `delete from public.login_attempts where created_at > now() - interval '1 day' and not success;`
- **فقدان حساب المالك كليًا:** أنشئي مستخدمًا من Authentication ← Users ← *Add user*، ثم في SQL Editor:
  ```sql
  insert into public.profiles (id, full_name, role, email)
  values ('<USER_ID>', 'اسم المديرة', 'owner', 'email@example.com')
  on conflict (id) do update set role = 'owner', is_active = true, status = 'active';
  ```
  (SQL Editor يعمل بصلاحية المالك وهو الطريق الرسمي الوحيد لتجاوز RLS.)

---

## 10) الاختبارات

```bash
npm test                     # 73 اختبار وحدة وواجهة (Vitest + jsdom)
# اختبارات RLS وسير الاعتماد على Postgres حقيقي:
export TEST_DATABASE_URL=postgres://postgres@localhost:54329/sap_test
npm run test:db              # 38 اختبار تكامل (ينشئ القاعدة ويطبق migrations مرتين)
npm run test:e2e             # 12 اختبار Playwright (سطح المكتب + الجوال)
```

ما تغطيه الاختبارات:
- التحقق من النماذج (Zod)، انتقالات الحالات، حسابات الإنجاز والأثر والتحليل الآلي، المقارنة بين النسخ، الاستيراد من Excel والقوالب.
- RLS لكل دور (قراءة/إنشاء/تعديل/حذف)، منع anon، منع المعلمة من تقارير غيرها، منع رفع الدور، منع قراءة تجزئة الرموز، المستخدمة المعطلة.
- السيناريو الكامل: إسناد ← تنبيه ومهمة ← بدء التقرير ← إرسال ← إعادة مع سبب ← تعديل نفس التقرير وإعادة الإرسال (إصدار 2 دون تكرار) ← اعتماد إشرافي ← توصية ← اعتماد نهائي ← تحقق QR.
- رفع الملفات: الأنواع والحجم والتوقيع الثنائي ومسارات التخزين وسياساته.
- رموز الدخول: التوليد والتجزئة والمقارنة الآمنة والقفل التدريجي.
- الواجهة: RTL، الجوال دون تمرير أفقي، لوحة المفاتيح، رسائل الخطأ العربية، انقطاع الشبكة وإعادة التحميل، الطباعة A4 وتوليد PDF.

> لتشغيل `test:db` دون Docker يكفي PostgreSQL 16+ محلي؛ الملف `tests/db/supabase-stub.sql` يحاكي مخططات auth وstorage. مع `supabase start` استخدمي `postgres://postgres:postgres@localhost:54322/sap_test`.

---

## 11) ملاحظات الأمان

- لا يوجد `service_role` في الواجهة أو المستودع؛ يُستخدم داخل Edge Functions فقط.
- كل الجداول عليها RLS، و anon لا يصل لأي بيانات (عدا `verify_report` التي تعيد بيانات مختصرة غير شخصية، و `public_branding` لاسم المدرسة).
- الدور يُقرأ من `profiles` عبر `auth.uid()`؛ مشغلات تمنع تغيير الدور أو حالة التقرير بطلب مباشر من المتصفح.
- رموز المعلمات: SHA-256 مع pepper سري، تظهر مرة واحدة، قابلة للإلغاء والتدوير، والرابط يضع الرمز بعد `#` حتى لا يُسجل في الخوادم.
- قفل تدريجي وتسجيل محاولات الدخول (بتجزئة المعرّف وعنوان IP)، وحدود معدل للدخول وإصدار الرموز والاعتماد والاستبانة.
- CSP مقيدة بنطاق Supabase، CORS مقيد بـ `ALLOWED_ORIGINS`، HTTPS إلزامي في Render (HSTS).
- التحقق من المدخلات في الواجهة (Zod) والخادم (Zod في الوظائف + قيود CHECK في قاعدة البيانات)، والنصوص تُنظف من HTML، والروابط `https` فقط.
- الملفات: فحص الامتداد وMIME والتوقيع الثنائي والحجم، مع قيود Buckets في الخادم، وأسماء عشوائية في المسار.
- السجلات لا تحتوي كلمات مرور أو رموز أو بيانات شخصية كاملة؛ سجل التدقيق يحفظ أسماء الحقول المعدلة وقيم الحالة فقط.

## 12) حدود معروفة وتطوير مستقبلي
- ملف PDF يُنشأ في المتصفح كصور عالية الدقة لضمان صحة الخط العربي (النص غير قابل للتحديد داخل PDF). الطباعة المباشرة (Ctrl+P ← حفظ PDF) تعطي نصًا قابلًا للتحديد.
- تنبيهات «قرب الموعد» تُحدَّث عند دخول أي مستخدمة؛ لجدولتها آليًا فعّلي pg_cron:
  `select cron.schedule('due-reminders', '0 5 * * *', 'select public.refresh_due_notifications()');`
- تكامل واتساب/البريد غير مفعل عمدًا ويحتاج موافقة صريحة قبل إضافته.
