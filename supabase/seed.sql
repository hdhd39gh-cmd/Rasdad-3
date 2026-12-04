-- بيانات تجريبية غير حساسة: فصل دراسي، خطة، بنك برامج ومناسبات، مؤشرات تقويم خارجي.
-- لا تتضمن مستخدمات ولا كلمات مرور. المستخدمات تُنشأ من رابط الإعداد ولوحة الإدارة.
-- آمنة لإعادة التشغيل.

insert into public.academic_terms (id, year_label, term_label, start_date, end_date, is_current) values
  ('11111111-1111-4111-8111-111111111111', '1448هـ', 'الفصل الدراسي الأول', '2026-08-23', '2026-12-31', true)
on conflict (id) do nothing;
update public.school_settings set current_term_id = '11111111-1111-4111-8111-111111111111' where id = 1 and current_term_id is null;

insert into public.activity_plans (id, title, plan_type, term_id, year_label, vision, mission, general_goal, detailed_goals,
  target_group, need_addressed, success_indicators, resources, budget, start_date, end_date, status) values
  ('22222222-2222-4222-8222-222222222222', 'خطة النشاط الطلابي للفصل الأول', 'term', '11111111-1111-4111-8111-111111111111', '1448هـ',
   'طالبة واعية مبدعة معتزة بهويتها', 'تقديم برامج نوعية تنمي القيم والمهارات وتعزز الانتماء',
   'تنمية شخصية الطالبة وصقل مهاراتها عبر برامج نشاط متوازنة',
   array['تعزيز الهوية الوطنية', 'تنمية مهارات التواصل', 'غرس القيم الإسلامية', 'تشجيع العمل التطوعي'],
   'طالبات المرحلة الابتدائية', 'ضعف المشاركة في البرامج اللاصفية لدى بعض الصفوف',
   array['مشاركة 80% من الطالبات في برنامج واحد على الأقل', 'تنفيذ 90% من البرامج المخططة'],
   'قاعة النشاط، المسرح المدرسي، أدوات فنية', 3500, '2026-08-23', '2026-12-31', 'draft')
on conflict (id) do nothing;

insert into public.programs (title, program_type, field_id, plan_id, term_id, description, general_goal, detailed_goals, target_group,
  stage, grades, expected_beneficiaries, start_date, location, duration_label, impact_tool, occasion, reference_url, priority, success_indicator, is_bank_template)
select v.title, v.ptype::public.program_type, f.id, '22222222-2222-4222-8222-222222222222', '11111111-1111-4111-8111-111111111111',
       v.descr, v.goal, v.goals, 'طالبات المدرسة', 'ابتدائي', v.grades, v.expected, v.d::date, v.loc, v.dur,
       v.tool::public.impact_tool, v.occ::public.occasion_kind, v.ref, v.pri::public.priority_level, v.ind, true
from (values
  ('اليوم الوطني السعودي', 'occasion', 'المجال الوطني', 'فعاليات احتفالية بذكرى توحيد المملكة', 'تعزيز الانتماء الوطني',
     array['التعريف بتاريخ التوحيد', 'تنمية الاعتزاز بالوطن'], array['1','2','3','4','5','6'], 300, '2026-09-23', 'الساحة المدرسية', 'يوم دراسي', 'survey', 'national', 'https://ien.edu.sa', 'high', 'مشاركة 90% من الطالبات'),
  ('اليوم العالمي للمعلم', 'occasion', 'المجال الثقافي', 'تكريم المعلمات وإبراز دورهن', 'تقدير المعلمة',
     array['غرس قيمة الوفاء', 'تعزيز العلاقة بين الطالبة والمعلمة'], array['1','2','3','4','5','6'], 300, '2026-10-05', 'المسرح المدرسي', 'حصتان', 'observation', 'international', null, 'medium', 'رضا 85%'),
  ('أسبوع الفضاء العالمي', 'program', 'المجال العلمي', 'أركان علمية ومسابقات عن الفضاء', 'تنمية الاتجاه العلمي',
     array['التعرف على المجموعة الشمسية', 'تنمية مهارة البحث'], array['4','5','6'], 150, '2026-10-06', 'مصادر التعلم', 'أسبوع', 'pre_post_test', 'international', null, 'medium', 'تحسن 20% في الاختبار البعدي'),
  ('حملة النظافة مسؤوليتي', 'campaign', 'المجال الصحي والرياضي', 'حملة توعوية بالنظافة الشخصية والمدرسية', 'نشر ثقافة النظافة',
     array['تعزيز السلوك الصحي'], array['1','2','3'], 120, '2026-10-20', 'الفصول', 'أسبوع', 'participation_rate', null, null, 'low', 'مشاركة 75%'),
  ('مسابقة القرآن الكريم', 'competition', 'المجال الديني والقيمي', 'مسابقة حفظ وتلاوة', 'تشجيع حفظ القرآن',
     array['تحفيز الحفظ', 'تحسين التلاوة'], array['1','2','3','4','5','6'], 80, '2026-11-03', 'مصلى المدرسة', 'يومان', 'observation', 'religious', null, 'high', 'مشاركة 80 طالبة'),
  ('مبادرة صديقة البيئة التطوعية', 'volunteering', 'المجال الاجتماعي والتطوعي', 'زراعة وتشجير حديقة المدرسة', 'تعزيز العمل التطوعي',
     array['غرس قيمة التطوع', 'الحفاظ على البيئة'], array['5','6'], 60, '2026-11-17', 'حديقة المدرسة', 'يوم', 'survey', null, null, 'medium', '60 ساعة تطوعية'),
  ('ورشة مهارات العرض والإلقاء', 'workshop', 'المجال المهني والمهاري', 'تدريب الطالبات على الإلقاء', 'تنمية مهارات التواصل',
     array['تقوية الثقة بالنفس'], array['4','5','6'], 40, '2026-12-01', 'قاعة النشاط', 'ساعتان', 'pre_post_test', null, null, 'medium', 'تحسن 25%'),
  ('ركن الأسرة والمجتمع: لقاء أولياء الأمور', 'program', 'المجال الاجتماعي والتطوعي', 'لقاء تعريفي بأنشطة المدرسة', 'تعزيز الشراكة مع الأسرة',
     array['إشراك الأسرة في البرامج'], array['1','2','3','4','5','6'], 200, '2026-12-08', 'المسرح المدرسي', 'ساعتان', 'survey', 'school', null, 'medium', 'حضور 150 ولي أمر')
) as v(title, ptype, field, descr, goal, goals, grades, expected, d, loc, dur, tool, occ, ref, pri, ind)
left join public.activity_fields f on f.name = v.field
where not exists (select 1 from public.programs p where p.title = v.title);

insert into public.evaluation_indicators (number, standard, domain, text, requirement, level, progress, due_date) values
  ('2.3.1', 'النشاط الطلابي', 'التعليم والتعلم', 'تنفذ المدرسة برامج نشاط متنوعة وفق خطة معتمدة', 'خطة النشاط المعتمدة + تقارير البرامج المنفذة', 'in_progress', 40, '2026-12-20'),
  ('2.3.2', 'النشاط الطلابي', 'التعليم والتعلم', 'تقيس المدرسة أثر برامج النشاط على الطالبات', 'أدوات قياس الأثر ونتائجها', 'not_started', 0, '2026-12-25'),
  ('3.1.4', 'البيئة المدرسية', 'البيئة المدرسية', 'تعزز المدرسة الهوية الوطنية والقيم', 'شواهد برامج المناسبات الوطنية', 'in_progress', 55, '2026-12-15'),
  ('4.2.1', 'الشراكة المجتمعية', 'المجتمع والأسرة', 'تشرك المدرسة الأسرة في برامجها', 'محاضر اللقاءات وصور المشاركة', 'not_started', 0, '2027-01-10')
on conflict (number) do nothing;
