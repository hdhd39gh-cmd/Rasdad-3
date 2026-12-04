-- =====================================================================
-- 0008 — البيانات المرجعية: الأدوار، الصلاحيات، المجالات، المجلدات الافتراضية
-- قابلة لإعادة التشغيل؛ لا تُعيد الكتابة فوق تعديلات المديرة (on conflict do nothing)
-- =====================================================================

insert into public.roles(key, name_ar, description, sort_order) values
  ('owner',       'مديرة المدرسة',     'المالك الأعلى: تحكم كامل واعتماد نهائي', 1),
  ('coordinator', 'رائدة النشاط',      'المنسقة: الخطط والبرامج والإسناد والمراجعة الأولية', 2),
  ('teacher',     'معلمة',             'تنفيذ البرامج المسندة ورفع التقارير', 3),
  ('supervisor',  'مشرفة / مراجعة',    'قراءة وإضافة ملاحظات واعتماد إشرافي', 4)
on conflict (key) do nothing;

insert into public.permissions(key, name_ar, category) values
  ('users.manage',          'إدارة المستخدمات والصلاحيات',   'الإدارة'),
  ('codes.manage',          'إصدار رموز الدخول وإلغاؤها',     'الإدارة'),
  ('settings.manage',       'إدارة إعدادات المدرسة',          'الإدارة'),
  ('backup.export',         'تصدير النسخة الاحتياطية',        'الإدارة'),
  ('audit.read',            'قراءة سجل العمليات',             'الإدارة'),
  ('signatures.manage',     'إدارة التوقيعات والختم',         'الاعتماد'),
  ('signatures.own',        'رفع توقيعي الشخصي',              'الاعتماد'),
  ('plans.manage',          'إدارة خطط النشاط',               'التخطيط'),
  ('plans.approve',         'اعتماد خطط النشاط',              'التخطيط'),
  ('programs.manage',       'إدارة البرامج والمناسبات',       'التخطيط'),
  ('programs.assign',       'إسناد البرامج للمعلمات',         'التخطيط'),
  ('reports.review',        'مراجعة التقارير والتوصية',       'الاعتماد'),
  ('reports.approve_final', 'الاعتماد النهائي للتقارير',      'الاعتماد'),
  ('reports.supervise',     'ملاحظات واعتماد إشرافي',         'الاعتماد'),
  ('indicators.manage',     'إدارة مؤشرات التقويم الخارجي',   'المؤشرات'),
  ('folders.manage',        'إدارة مجلدات المكتبة',           'الملفات'),
  ('documents.upload',      'رفع ملفات المكتبة',              'الملفات'),
  ('stats.read_all',        'الاطلاع على كل الإحصاءات',       'التقارير')
on conflict (key) do nothing;

insert into public.role_permissions(role_key, permission_key)
select 'owner', key from public.permissions
on conflict do nothing;

insert into public.role_permissions(role_key, permission_key) values
  ('coordinator', 'signatures.own'), ('coordinator', 'plans.manage'), ('coordinator', 'programs.manage'),
  ('coordinator', 'programs.assign'), ('coordinator', 'reports.review'), ('coordinator', 'indicators.manage'),
  ('coordinator', 'folders.manage'), ('coordinator', 'documents.upload'), ('coordinator', 'stats.read_all'),
  ('coordinator', 'audit.read'),
  ('supervisor', 'reports.supervise'), ('supervisor', 'stats.read_all')
on conflict do nothing;

insert into public.activity_fields(name, color, sort_order) values
  ('المجال الوطني',              '#0f4c5c', 1),
  ('المجال الديني والقيمي',      '#2f6f4f', 2),
  ('المجال الثقافي',             '#7a3e48', 3),
  ('المجال العلمي',              '#2b5d8a', 4),
  ('المجال الاجتماعي والتطوعي',  '#8a6d2b', 5),
  ('المجال الصحي والرياضي',      '#3f7f7a', 6),
  ('المجال الفني',               '#8f4f7a', 7),
  ('المجال المهني والمهاري',     '#5b5b8a', 8)
on conflict (name) do nothing;

insert into public.folders(name, icon, sort_order, is_template) values
  ('الخطة العامة للنشاط',                         'folder-kanban', 1, true),
  ('الخطة الفصلية',                               'calendar-range', 2, true),
  ('البرامج والمناسبات الوطنية والعالمية',        'flag', 3, true),
  ('جداول المسؤوليات والإسناد',                   'table', 4, true),
  ('نشاط الأسبوع',                                 'calendar-days', 5, true),
  ('العروض والتصاميم',                            'presentation', 6, true),
  ('اللجان والمحاضر',                             'users', 7, true),
  ('المسابقات',                                   'trophy', 8, true),
  ('برنامج يوم المعلم',                           'award', 9, true),
  ('سجل رائدة النشاط الشهري',                     'notebook', 10, true),
  ('مسؤولية القرآن أو البرامج القيمية',           'book-open', 11, true),
  ('اليوم الوطني ويوم التأسيس والمناسبات الرسمية', 'landmark', 12, true),
  ('أسبوع الفضاء والبرامج العلمية',               'rocket', 13, true),
  ('ركن الأسرة والمجتمع',                         'home', 14, true),
  ('المبادرات والتطوع',                           'heart-handshake', 15, true),
  ('التقارير وقياس الأثر',                        'bar-chart', 16, true),
  ('الشواهد المعتمدة',                            'badge-check', 17, true)
on conflict do nothing;

update public.school_settings set program_types = '[
  {"key":"program","label":"برنامج"},{"key":"initiative","label":"مبادرة"},{"key":"occasion","label":"مناسبة"},
  {"key":"competition","label":"مسابقة"},{"key":"campaign","label":"حملة"},{"key":"workshop","label":"ورشة"},
  {"key":"visit","label":"زيارة"},{"key":"volunteering","label":"تطوع"},{"key":"other","label":"أخرى"}]'::jsonb
where id = 1 and program_types = '[]'::jsonb;
