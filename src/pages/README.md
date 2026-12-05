# منصة إدارة النشاط المدرسي

نظام عربي (RTL) متكامل لإدارة النشاط الطلابي في **مدرسة ابتدائية بنات واحدة**: الخطط والبرامج، إسناد البرامج للمعلمات برابط/رمز خاص، تقارير التنفيذ من الجوال مع الشواهد، المراجعة والاعتماد الإلكتروني بالتوقيع والختم، التقرير الرسمي PDF، قياس الأثر، مؤشرات التقويم الخارجي، والإحصاءات.

- **الواجهة:** React 19 + TypeScript + Vite 8 + Tailwind CSS 4 + React Hook Form + Zod + TanStack Query + Recharts + Lucide
- **قاعدة البيانات:** Supabase (PostgreSQL + Auth + Storage)
- **الاستضافة:** موقع ثابت (Static Site) على Render
- **العمليات الحساسة:** 8 وظائف Supabase Edge Functions (كل وظيفة ملف واحد يُلصق من لوحة Supabase)
- **الأمان:** RLS على كل جدول، العمليات الحساسة في الخادم فقط، رموز مخزنة كتجزئة فقط، قفل تدريجي، سجل تدقيق

> **التشغيل باختصار:** GitHub ← ملفات SQL في Supabase ← لصق 8 وظائف في لوحة Supabase ← Static Site في Render بقيمتين. لا يحتاج سطر أوامر ولا أسرارًا إضافية.

---

## 1) الافتراضات المعتمدة (قابلة للتعديل)

| الافتراض | القيمة الافتراضية | مكان التعديل |
|---|---|---|
| المشروع لمدرسة واحدة في مشروع Supabase مستقل | لا يوجد `school_id` | — |
| مسؤولة المنصة (مديرة المدرسة أو رائدة النشاط) | أول من يسجل في المنصة، ثم تُغلق صفحة التسجيل | — |
| الدخول للجميع | رقم الهوية + كلمة المرور (8 أحرف وحرف ورقم) | — |
| إضافة المستخدمات | برقم الهوية والصلاحية، مع رمز تفعيل (8 محارف) لكل واحدة | المستخدمون والصلاحيات |
| صلاحية رمز التفعيل | 90 يومًا، يستخدم مرة واحدة | الإعدادات ← الأمان |
| نسيان كلمة المرور | المسؤولة تصدر رمز تفعيل جديدًا | المستخدمون والصلاحيات |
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
├── render.yaml                    # نشر الموقع على Render (Static Site + ترويسات أمان)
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
│   ├── migrations/  12 ملف SQL مرتبة وقابلة لإعادة التشغيل
│   ├── functions/   8 وظائف جاهزة للصق (ملف index.ts واحد لكل وظيفة، مولدة من server/api)
│   └── seed.sql     بيانات تجريبية غير حساسة
├── server/
│   ├── api/         مصدر الوظائف الثماني (الإعداد، الدخول، التفعيل، المستخدمات، الرموز، الاعتماد، الاستبانة، النسخ الاحتياطي)
│   ├── lib/         HTTP، عميل Supabase الخادمي، الرموز والتجزئة
│   └── index.ts     خادم Node اختياري (بديل للوظائف)
├── scripts/build-functions.mjs  # npm run functions: يولد supabase/functions من server/api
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
- **الاعتماد النهائي** عبر الوظيفة `approve-report` فقط؛ الدالة `approve_report_final` لا يستدعيها إلا `service_role` بعد التحقق من هوية المديرة وتوقيعها، وتولد رمز التحقق QR.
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

## 5) خطوات التشغيل والنشر (GitHub + Supabase + Render)

### الخطوة 1: GitHub
ارفعي ملفات المشروع في جذر مستودع على GitHub (يجب أن يكون `package.json` و`render.yaml` في الجذر).

### الخطوة 2: قاعدة البيانات في Supabase
1. أنشئي مشروعًا في [supabase.com](https://supabase.com) (الخطة المجانية تكفي).
2. **SQL Editor ← New query**: الصقي محتوى ملفات `supabase/migrations/` بالترتيب (أو الملف المجمع `supabase-all-migrations.sql`) ثم **Run**.
3. اختياري: نفذي `supabase/seed.sql` لبيانات تجريبية.
4. **Authentication ← Sign In / Providers**: أوقفي **Allow new users to sign up** واتركي مزود **Email** مفعّلًا.
5. من **Project Settings ← API** انسخي ثلاث قيم: **Project URL** و **anon public** و **service_role** (السري).

للتحقق من نجاح قاعدة البيانات نفّذي في SQL Editor:
```sql
select (select count(*) from pg_tables where schemaname='public') tables,
       (select count(*) from pg_policies where schemaname='public') policies,
       (select count(*) from storage.buckets) buckets;
```
النتيجة المتوقعة: `32 | 73 | 4`.

### الخطوة 3: وظائف Supabase (من اللوحة، دون سطر أوامر)
لكل وظيفة من الثماني في مجلد `supabase/functions/`:

`access-codes` ، `activate` ، `approve-report` ، `backup-export` ، `bootstrap-admin` ، `impact-survey` ، `manage-users` ، `password-login`

1. Supabase ← **Edge Functions** ← **Deploy a new function** ← **Via Editor**.
2. اسم الوظيفة: **نفس اسم المجلد تمامًا** (مثل `password-login`).
3. احذفي الكود الافتراضي، والصقي محتوى `supabase/functions/<الاسم>/index.ts` كاملًا.
4. **Deploy function**.
5. افتحي الوظيفة ← **Details** (أو Settings) ← أوقفي **Enforce JWT Verification** (Verify JWT) ← **Save**. الوظائف تتحقق من الجلسة بنفسها، وبعضها يُستدعى قبل الدخول.

لا تحتاج الوظائف أي أسرار: Supabase يوفر لها `SUPABASE_URL` و`SUPABASE_ANON_KEY` و`SUPABASE_SERVICE_ROLE_KEY` تلقائيًا، ويُشتق ملح تجزئة الرموز من مفتاح الخدمة.
اختياري للتشديد: Edge Functions ← **Secrets** ← `ALLOWED_ORIGINS` = رابط موقعك.

### الخطوة 4: Render (Static Site)
1. **New ← Static Site** واربطي المستودع.
2. الإعدادات:

| الخانة | القيمة |
|---|---|
| Root Directory | فارغة |
| Build Command | `npm ci && npm run build` |
| Publish Directory | `dist` |

3. **Environment Variables**:

| المتغير | القيمة |
|---|---|
| `NODE_VERSION` | `22` |
| `VITE_SUPABASE_URL` | Project URL |
| `VITE_SUPABASE_ANON_KEY` | مفتاح anon (العام) |

4. بعد الإنشاء: **Redirects/Rewrites** ← Source `/*` ← Destination `/index.html` ← Action **Rewrite** ← Save.
5. **Manual Deploy ← Deploy latest commit** إن لم يبدأ تلقائيًا. بعد **Live** افتحي الرابط وسجّلي فورًا كمسؤولة المنصة.
6. في Supabase ← **Authentication ← URL Configuration** ضعي الرابط في **Site URL**.

> لا يوضع مفتاح `service_role` في Render إطلاقًا؛ هو داخل Supabase فقط.

### بديل: خادم Node بدل الوظائف
إن فضّلتِ Render **Web Service**: Build `npm ci && VITE_API_BASE=/api npm run build`، Start `npm start`، والمتغيرات `SUPABASE_URL` و`SUPABASE_ANON_KEY` و`SUPABASE_SERVICE_ROLE_KEY`.

## 6) التشغيل المحلي (للمطورين)
```bash
npm install
npx supabase start && npx supabase db reset   # Supabase محلي + الجداول + الوظائف
cp .env.example .env                          # VITE_SUPABASE_URL و VITE_SUPABASE_ANON_KEY من مخرجات supabase start
npm run dev                                   # http://localhost:5173
npm run functions                             # بعد تعديل server/api: إعادة توليد supabase/functions
```

## 7) الدخول والحسابات (مثل منصة مدار)

**أول مرة:** افتحي رابط الموقع، فتظهر صفحة «تسجيل مسؤولة المنصة». سجّلي الاسم ورقم الهوية والصفة (مديرة المدرسة أو رائدة النشاط) واسم المدرسة وكلمة المرور. بعد أول تسجيل تُغلق الصفحة نهائيًا، فسجّلي فور النشر.

**إضافة المستخدمات:** «المستخدمون والصلاحيات» ← «إضافة مستخدمة» (أو استيراد Excel): الاسم ورقم الهوية والصلاحية:

| الصلاحية | ماذا ترى وتفعل |
|---|---|
| معلمة | برامجها المسندة وتقاريرها فقط |
| رائدة النشاط | الخطط والبرامج والإسناد والمراجعة والمؤشرات |
| مشرفة / مراجعة | قراءة وملاحظات واعتماد إشرافي |
| مسؤولة منصة | كل شيء (تمنحها مسؤولة منصة فقط) |

يظهر **رمز تفعيل** مرة واحدة (مع زر «نسخ رسالة جاهزة» للإرسال، وتنزيل Excel عند الاستيراد).

**تفعيل الحساب:** تدخل الموظفة المنصة ← «تفعيل الحساب» ← رقم الهوية + رمز التفعيل ← تختار كلمة مرورها. بعدها تدخل دائمًا برقم الهوية وكلمة المرور.

**نسيان كلمة المرور:** المسؤولة تضغط «رمز جديد» بجانب اسمها، والموظفة تفعّل من جديد بكلمة مرور جديدة (تُلغى جلساتها القديمة تلقائيًا). ولتغيير كلمة المرور الحالية: أيقونة المفتاح في أعلى الصفحة.

**بعد الدخول:** ارفعي توقيعك وختم المدرسة من «التوقيع والختم».

> **مهم:** في Supabase ← Authentication ← Sign In / Providers، أوقفي **Allow new users to sign up** فقط، واتركي مزود **Email** مفعّلًا (الحسابات تستخدمه داخليًا لكلمات المرور؛ لا يُرسل أي بريد).

## 8) ملاحظات الاستضافة المجانية
- الموقع الثابت على Render لا يتوقف ولا يتأخر في الفتح.
- الخطة المجانية في Supabase تشمل 500 ألف استدعاء للوظائف شهريًا، وهو أكثر من كافٍ لمدرسة.
- مشروع Supabase المجاني يتوقف بعد أسبوع بلا استخدام ويعود بزر **Restore**.
- الخطط المدفوعة تمنع التوقف وتوفر نسخًا احتياطية يومية.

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
- **نسيان كلمة مرور مسؤولة المنصة:** إن وُجدت مسؤولة منصة أخرى تصدر لها رمزًا جديدًا. وإلا: في Supabase ← SQL Editor اعرفي البريد الداخلي للحساب:
  `select u.email from auth.users u join public.user_identities i on i.profile_id = u.id where i.national_id = 'رقم_الهوية';`
  ثم Authentication ← Users ← ابحثي بهذا البريد ← **Reset password** واكتبي كلمة مرور جديدة.
- **قفل الحساب بسبب المحاولات:** ينتهي تلقائيًا، أو نفّذي في SQL Editor:
  `delete from public.login_attempts where created_at > now() - interval '1 day' and not success;`
- **فقدان حساب المالك كليًا:** أنشئي مستخدمًا من Authentication ← Users ← *Add user* (أي بريد وكلمة مرور)، ثم في SQL Editor:
  ```sql
  insert into public.profiles (id, full_name, role, activated_at)
  values ('<USER_ID>', 'اسم المديرة', 'owner', now())
  on conflict (id) do update set role = 'owner', is_active = true, status = 'active';
  insert into public.user_identities (profile_id, national_id) values ('<USER_ID>', 'رقم_الهوية')
  on conflict (profile_id) do update set national_id = excluded.national_id;
  ```
  (SQL Editor يعمل بصلاحية المالك وهو الطريق الرسمي الوحيد لتجاوز RLS.)

---

## 10) الاختبارات

```bash
npm test                     # 75 اختبار وحدة وواجهة (Vitest + jsdom)
# اختبارات RLS وسير الاعتماد على Postgres حقيقي:
export TEST_DATABASE_URL=postgres://postgres@localhost:54329/sap_test
npm run test:db              # 40 اختبار تكامل (ينشئ القاعدة ويطبق migrations مرتين)
npm run test:e2e             # 14 اختبار Playwright (سطح المكتب + الجوال)
# على Supabase فارغ (supabase start ثم supabase db reset):
SUPABASE_URL=... SUPABASE_ANON_KEY=... bash tests/smoke/server-flow.sh   # 26 فحصًا لتدفق الحسابات على الوظائف
npm run build && npx vite preview --port 4180 &
BASE=http://localhost:4180 node tests/smoke/ui-flow.mjs                  # المتصفح الكامل على الموقع الثابت بلا محاكاة
```

ما تغطيه الاختبارات:
- التحقق من النماذج (Zod)، انتقالات الحالات، حسابات الإنجاز والأثر والتحليل الآلي، المقارنة بين النسخ، الاستيراد من Excel والقوالب.
- RLS لكل دور (قراءة/إنشاء/تعديل/حذف)، منع anon، منع المعلمة من تقارير غيرها، منع رفع الدور، منع قراءة تجزئة الرموز، المستخدمة المعطلة.
- تدفق الحسابات على Supabase حقيقي: التسجيل الأول ← إضافة برقم الهوية ← التفعيل بالرمز ← الدخول ← رمز جديد ← القفل ← الاستيراد ← التعطيل.
- السيناريو الكامل: إسناد ← تنبيه ومهمة ← بدء التقرير ← إرسال ← إعادة مع سبب ← تعديل نفس التقرير وإعادة الإرسال (إصدار 2 دون تكرار) ← اعتماد إشرافي ← توصية ← اعتماد نهائي ← تحقق QR.
- رفع الملفات: الأنواع والحجم والتوقيع الثنائي ومسارات التخزين وسياساته.
- رموز التفعيل ورقم الهوية: التوليد والتجزئة والمقارنة الآمنة والقفل التدريجي والأرقام العربية.
- الواجهة: RTL، الجوال دون تمرير أفقي، لوحة المفاتيح، رسائل الخطأ العربية، انقطاع الشبكة وإعادة التحميل، الطباعة A4 وتوليد PDF.

> لتشغيل `test:db` دون Docker يكفي PostgreSQL 16+ محلي؛ الملف `tests/db/supabase-stub.sql` يحاكي مخططات auth وstorage. مع `supabase start` استخدمي `postgres://postgres:postgres@localhost:54322/sap_test`.

---

## 11) ملاحظات الأمان

- لا يوجد `service_role` في الواجهة أو المستودع أو Render؛ تستخدمه وظائف Supabase فقط (يوفره Supabase لها تلقائيًا).
- كل الجداول عليها RLS، و anon لا يصل لأي بيانات (عدا `verify_report` التي تعيد بيانات مختصرة غير شخصية، و `public_branding` لاسم المدرسة).
- الدور يُقرأ من `profiles` عبر `auth.uid()`؛ مشغلات تمنع تغيير الدور أو حالة التقرير بطلب مباشر من المتصفح.
- رموز التفعيل: SHA-256 مع pepper سري، تظهر مرة واحدة، تُستخدم مرة واحدة، قابلة للإلغاء، وتنتهي بعد مدة.
- رقم الهوية في جدول مستقل لا تقرؤه إلا صاحبته أو من تدير المستخدمات، ولا يُكتب إلا من الخادم.
- قفل تدريجي وتسجيل محاولات الدخول (بتجزئة المعرّف وعنوان IP)، وحدود معدل للدخول وإصدار الرموز والاعتماد والاستبانة.
- CSP مقيدة بنطاق Supabase، CORS قابل للتقييد بـ `ALLOWED_ORIGINS`، HTTPS إلزامي في Render (HSTS) مع ترويسات أمان من `render.yaml`.
- التحقق من المدخلات في الواجهة (Zod) والوظائف (Zod + قيود CHECK في قاعدة البيانات)، والنصوص تُنظف من HTML، والروابط `https` فقط.
- الملفات: فحص الامتداد وMIME والتوقيع الثنائي والحجم، مع قيود Buckets في الخادم، وأسماء عشوائية في المسار.
- السجلات لا تحتوي كلمات مرور أو رموز أو بيانات شخصية كاملة؛ سجل التدقيق يحفظ أسماء الحقول المعدلة وقيم الحالة فقط.

## 12) حدود معروفة وتطوير مستقبلي
- ملف PDF يُنشأ في المتصفح كصور عالية الدقة لضمان صحة الخط العربي (النص غير قابل للتحديد داخل PDF). الطباعة المباشرة (Ctrl+P ← حفظ PDF) تعطي نصًا قابلًا للتحديد.
- تنبيهات «قرب الموعد» تُحدَّث عند دخول أي مستخدمة؛ لجدولتها آليًا فعّلي pg_cron:
  `select cron.schedule('due-reminders', '0 5 * * *', 'select public.refresh_due_notifications()');`
- تكامل واتساب/البريد غير مفعل عمدًا ويحتاج موافقة صريحة قبل إضافته.
