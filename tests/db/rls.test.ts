// اختبارات تكامل لسياسات RLS لكل دور: قراءة، إنشاء، تعديل، حذف + سير الاعتماد الكامل.
// تتطلب TEST_DATABASE_URL (قاعدة Postgres مع supabase-stub أو `supabase start`).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type pg from 'pg';
import { DB_URL, as, asAnon, asService, connect, createUser, expectDenied } from './helpers';

const d = DB_URL ? describe : describe.skip;

d('RLS والصلاحيات وسير الاعتماد', () => {
  let c: pg.Client;
  let owner: string, coord: string, teacherA: string, teacherB: string, supervisor: string;
  let programId: string, programB: string, publicProgram: string;

  beforeAll(async () => {
    c = await connect();
    owner = await createUser(c, 'owner', 'مديرة الاختبار');
    coord = await createUser(c, 'coordinator', 'رائدة الاختبار');
    teacherA = await createUser(c, 'teacher', 'المعلمة أ');
    teacherB = await createUser(c, 'teacher', 'المعلمة ب');
    supervisor = await createUser(c, 'supervisor', 'المشرفة');
  });
  afterAll(async () => { await c?.end(); });

  describe('دور anon', () => {
    it('لا يقرأ أي بيانات خاصة', async () => {
      for (const t of ['profiles', 'programs', 'execution_reports', 'school_settings', 'audit_logs', 'access_codes', 'attachments']) {
        await expectDenied(asAnon(c, `select * from public.${t} limit 1`), /permission denied/);
      }
    });
    it('لا يستدعي دوال سير العمل', async () => {
      await expectDenied(asAnon(c, 'select public.submit_report(gen_random_uuid())'), /permission denied/);
    });
  });

  describe('البرامج', () => {
    it('المنسقة تنشئ برنامجًا برمز تلقائي', async () => {
      const r = await as(c, coord, `insert into public.programs(title, start_date) values ('برنامج اليوم الوطني', '2026-09-23') returning id, code`);
      programId = r.rows[0].id;
      expect(r.rows[0].code).toMatch(/^PRG-2026-\d{4}$/);
      programB = (await as(c, coord, `insert into public.programs(title) values ('برنامج المعلمة ب') returning id`)).rows[0].id;
      publicProgram = (await as(c, coord, `insert into public.programs(title, is_public) values ('برنامج عام للجميع', true) returning id`)).rows[0].id;
    });
    it('المعلمة لا تنشئ ولا تعدل ولا تحذف البرامج', async () => {
      await expectDenied(as(c, teacherA, `insert into public.programs(title) values ('محاولة')`), /row-level security/);
      const u = await as(c, teacherA, `update public.programs set title = 'تغيير' where id = $1`, [programId]);
      expect(u.rowCount).toBe(0);
      const del = await as(c, teacherA, `delete from public.programs where id = $1`, [programId]);
      expect(del.rowCount).toBe(0);
    });
    it('المشرفة تقرأ ولا تعدل', async () => {
      const r = await as(c, supervisor, `select id from public.programs where id = $1`, [programId]);
      expect(r.rowCount).toBe(1);
      await expectDenied(as(c, supervisor, `insert into public.programs(title) values ('محاولة')`), /row-level security/);
    });
    it('المعلمة ترى البرامج العامة فقط قبل الإسناد', async () => {
      const r = await as(c, teacherA, `select id from public.programs`);
      expect(r.rows.map((x) => x.id)).toEqual([publicProgram]);
    });
  });

  describe('الإسناد', () => {
    it('المعلمة لا تستطيع إسناد برنامج لنفسها', async () => {
      await expectDenied(as(c, teacherA, `insert into public.program_assignments(program_id, lead_teacher_id) values ($1, $2)`, [programId, teacherA]), /row-level security/);
    });
    it('المنسقة تسند وتضيف متعاونة، وتصل التنبيهات والمهمة', async () => {
      await as(c, coord, `insert into public.program_assignments(program_id, lead_teacher_id, due_date) values ($1, $2, current_date + 2)`, [programId, teacherA]);
      await as(c, coord, `insert into public.program_assignments(program_id, lead_teacher_id) values ($1, $2)`, [programB, teacherB]);
      await as(c, coord, `insert into public.program_collaborators(program_id, teacher_id) values ($1, $2)`, [programId, teacherB]);
      const n = await as(c, teacherA, `select kind from public.notifications`);
      expect(n.rows.some((x) => x.kind === 'assignment')).toBe(true);
      const t = await as(c, teacherA, `select * from public.teacher_tasks`);
      expect(t.rowCount).toBe(1);
      const p = await as(c, coord, `select status from public.programs where id = $1`, [programId]);
      expect(p.rows[0].status).toBe('assigned');
    });
    it('المعلمة ترى برامجها المسندة والمتعاونة فيها فقط', async () => {
      const a = await as(c, teacherA, `select id from public.programs order by title`);
      expect(a.rows.map((x) => x.id).sort()).toEqual([programId, publicProgram].sort());
      const b = await as(c, teacherB, `select id from public.programs`);
      expect(b.rows.map((x) => x.id).sort()).toEqual([programId, programB, publicProgram].sort());
    });
    it('سجل التدقيق يحفظ الإسناد', async () => {
      const r = await as(c, coord, `select * from public.audit_logs where table_name = 'program_assignments' and record_id = $1`, [programId]);
      expect(r.rowCount).toBeGreaterThan(0);
      expect(r.rows[0].actor_id).toBe(coord);
    });
    it('المعلمة لا تقرأ سجل التدقيق', async () => {
      const r = await as(c, teacherA, `select * from public.audit_logs`);
      expect(r.rowCount).toBe(0);
    });
  });

  describe('التقرير: إرسال ← إعادة ← تعديل ← اعتماد لنفس التقرير', () => {
    let reportId: string;
    it('المتعاونة لا تبدأ التقرير؛ المنفذة الرئيسية فقط', async () => {
      await expectDenied(as(c, teacherB, `select public.start_report($1)`, [programId]), /غير مسند/);
      reportId = (await as(c, teacherA, `select public.start_report($1) as id`, [programId])).rows[0].id;
      const again = (await as(c, teacherA, `select public.start_report($1) as id`, [programId])).rows[0].id;
      expect(again).toBe(reportId);
    });
    it('لا يمكن الإنشاء المباشر لتقرير خارج الإجراء', async () => {
      await expectDenied(as(c, teacherB, `insert into public.execution_reports(program_id, author_id) values ($1, $2)`, [programB, teacherB]));
    });
    it('المعلمة لا تغير الحالة مباشرة', async () => {
      await expectDenied(as(c, teacherA, `update public.execution_reports set status = 'approved' where id = $1`, [reportId]), /لا يمكن تغيير حالة/);
    });
    it('يرفض الإرسال دون الإقرار والحقول الأساسية', async () => {
      await expectDenied(as(c, teacherA, `select public.submit_report($1)`, [reportId]), /الإقرار/);
      await as(c, teacherA, `update public.execution_reports set declaration = true where id = $1`, [reportId]);
      await expectDenied(as(c, teacherA, `select public.submit_report($1)`, [reportId]), /أكملي/);
    });
    it('المعلمة تحفظ المسودة وترسل', async () => {
      await as(c, teacherA, `update public.execution_reports set executed_on = current_date, steps = 'الخطوات', results = 'النتائج', actual_beneficiaries = 120 where id = $1`, [reportId]);
      await as(c, teacherA, `insert into public.attachments(report_id, kind, url, caption) values ($1, 'link', 'https://example.org/x', 'رابط')`, [reportId]);
      const s = await as(c, teacherA, `select public.submit_report($1) as s`, [reportId]);
      expect(s.rows[0].s).toBe('submitted');
    });
    it('لا تعديل أثناء المراجعة', async () => {
      const u = await as(c, teacherA, `update public.execution_reports set results = 'تعديل' where id = $1`, [reportId]);
      expect(u.rowCount).toBe(0);
      await expectDenied(as(c, teacherA, `insert into public.attachments(report_id, kind, url) values ($1, 'link', 'https://example.org/y')`, [reportId]), /row-level security/);
    });
    it('المعلمة الأخرى لا ترى التقرير إلا إن كانت متعاونة؛ وغير المرتبطة لا تراه', async () => {
      const other = await createUser(c, 'teacher', 'معلمة غير مرتبطة');
      const r = await as(c, other, `select id from public.execution_reports where id = $1`, [reportId]);
      expect(r.rowCount).toBe(0);
      const att = await as(c, other, `select id from public.attachments where report_id = $1`, [reportId]);
      expect(att.rowCount).toBe(0);
      const v = await as(c, other, `select id from public.v_reports where id = $1`, [reportId]);
      expect(v.rowCount).toBe(0);
    });
    it('المعلمة لا تراجع ولا تعتمد', async () => {
      await expectDenied(as(c, teacherA, `select public.recommend_report($1, null)`, [reportId]), /صلاحية/);
      await expectDenied(as(c, teacherA, `select public.approve_report_final($1, $2, null)`, [reportId, teacherA]), /permission denied/);
    });
    it('المنسقة تبدأ المراجعة وتعيد التقرير مع السبب', async () => {
      await as(c, coord, `select public.start_review($1)`, [reportId]);
      await expectDenied(as(c, coord, `select public.return_report($1, 'قصير')`.replace('قصير', 'ق'), [reportId]), /سبب/);
      await as(c, coord, `select public.return_report($1, 'يرجى إضافة صور الشواهد')`, [reportId]);
      const r = await as(c, teacherA, `select status, return_reason from public.execution_reports where id = $1`, [reportId]);
      expect(r.rows[0]).toMatchObject({ status: 'returned', return_reason: 'يرجى إضافة صور الشواهد' });
      const n = await as(c, teacherA, `select * from public.notifications where kind = 'returned'`);
      expect(n.rowCount).toBe(1);
    });
    it('المعلمة تعدل نفس التقرير وتعيد الإرسال: لا تكرار وإصدار جديد', async () => {
      await as(c, teacherA, `update public.execution_reports set results = 'نتائج محدثة' where id = $1`, [reportId]);
      await as(c, teacherA, `select public.submit_report($1)`, [reportId]);
      const cnt = await as(c, coord, `select count(*)::int n from public.execution_reports where program_id = $1`, [programId]);
      expect(cnt.rows[0].n).toBe(1);
      const v = await as(c, teacherA, `select version, reason from public.report_versions where report_id = $1 order by version`, [reportId]);
      expect(v.rows).toEqual([{ version: 1, reason: 'submit' }, { version: 2, reason: 'resubmit' }]);
    });
    it('المشرفة تضيف ملاحظة واعتمادًا إشرافيًا دون تغيير الحالة', async () => {
      await as(c, supervisor, `select public.add_review_note($1, 'عمل متميز', true)`, [reportId]);
      const r = await as(c, supervisor, `select status from public.execution_reports where id = $1`, [reportId]);
      expect(r.rows[0].status).toBe('submitted');
      await expectDenied(as(c, supervisor, `select public.start_review($1)`, [reportId]), /صلاحية/);
    });
    it('المنسقة توصي بالاعتماد والمديرة تعتمد نهائيًا عبر الخادم', async () => {
      await as(c, coord, `select public.recommend_report($1, 'مكتمل')`, [reportId]);
      await expectDenied(asService(c, `select public.approve_report_final($1, $2, null)`, [reportId, coord]), /صلاحية الاعتماد النهائي/);
      const t = await asService(c, `select public.approve_report_final($1, $2, 'معتمد') as token`, [reportId, owner]);
      expect(t.rows[0].token).toMatch(/[0-9a-f-]{36}/);
      const r = await as(c, teacherA, `select status, version, approved_by from public.execution_reports where id = $1`, [reportId]);
      expect(r.rows[0]).toMatchObject({ status: 'approved', version: 2, approved_by: owner });
      const prog = await as(c, coord, `select status from public.programs where id = $1`, [programId]);
      expect(prog.rows[0].status).toBe('executed');
      const ap = await as(c, teacherA, `select level from public.approvals where report_id = $1 and status = 'active' order by created_at`, [reportId]);
      expect(ap.rows.map((x) => x.level)).toEqual(['supervisor', 'coordinator', 'principal']);
    });
    it('لا تعديل بعد الاعتماد، والتحقق العام يعيد بيانات مختصرة', async () => {
      const u = await as(c, teacherA, `update public.execution_reports set results = 'x' where id = $1`, [reportId]);
      expect(u.rowCount).toBe(0);
      const tok = (await as(c, owner, `select verification_token from public.execution_reports where id = $1`, [reportId])).rows[0].verification_token;
      const v = await asAnon(c, `select public.verify_report($1) as v`, [tok]);
      expect(v.rows[0].v).toMatchObject({ valid: true, version: 2 });
      expect(JSON.stringify(v.rows[0].v)).not.toContain('المعلمة');
    });
  });

  describe('المستخدمون والصلاحيات', () => {
    it('المعلمة لا ترفع دورها', async () => {
      await expectDenied(as(c, teacherA, `update public.profiles set role = 'owner' where id = $1`, [teacherA]), /الدور/);
    });
    it('المعلمة تعدل هاتفها فقط', async () => {
      const r = await as(c, teacherA, `update public.profiles set phone = '0500000000' where id = $1`, [teacherA]);
      expect(r.rowCount).toBe(1);
      const o = await as(c, teacherA, `update public.profiles set phone = '0500000001' where id = $1`, [teacherB]);
      expect(o.rowCount).toBe(0);
    });
    it('المنسقة لا تعدل صلاحيات المالك ولا الإعدادات', async () => {
      await expectDenied(as(c, coord, `insert into public.role_permissions values ('coordinator', 'settings.manage')`), /row-level security/);
      const s = await as(c, coord, `update public.school_settings set school_name = 'x' where id = 1`);
      expect(s.rowCount).toBe(0);
    });
    it('المديرة تعدل الإعدادات ولا تحذف صلاحيات المالك', async () => {
      const s = await as(c, owner, `update public.school_settings set school_name = 'مدرسة الاختبار' where id = 1`);
      expect(s.rowCount).toBe(1);
      const d = await as(c, owner, `delete from public.role_permissions where role_key = 'owner'`);
      expect(d.rowCount).toBe(0);
    });
    it('لا أحد يقرأ تجزئة الرموز من المتصفح', async () => {
      await expectDenied(as(c, owner, `select code_hash from public.access_codes`), /permission denied/);
      await expectDenied(as(c, owner, `select * from public.login_attempts`), /permission denied/);
    });
    it('المستخدمة المعطلة تفقد الوصول فورًا', async () => {
      const t = await createUser(c, 'teacher', 'معطلة');
      await c.query(`update public.profiles set is_active = false where id = $1`, [t]);
      const r = await as(c, t, `select * from public.programs`);
      expect(r.rowCount).toBe(0);
      const p = await as(c, t, `select * from public.profiles`);
      expect(p.rowCount).toBe(0);
    });
  });

  describe('التخزين', () => {
    it('المعلمة ترفع شاهدًا لمسار تقريرها القابل للتعديل فقط', async () => {
      const rid = (await as(c, teacherB, `select public.start_report($1) as id`, [programB])).rows[0].id;
      const ok = await as(c, teacherB, `insert into storage.objects(bucket_id, name) values ('report-evidence', $1) returning id`, [`${rid}/${teacherB}/a1b2c3.jpg`]);
      expect(ok.rowCount).toBe(1);
      await expectDenied(as(c, teacherB, `insert into storage.objects(bucket_id, name) values ('report-evidence', $1)`, [`${rid}/${teacherA}/x.jpg`]), /row-level security/);
      await expectDenied(as(c, teacherA, `insert into storage.objects(bucket_id, name) values ('report-evidence', $1)`, [`${rid}/${teacherA}/x.jpg`]), /row-level security/);
      const read = await as(c, teacherA, `select id from storage.objects where bucket_id = 'report-evidence' and name like $1`, [`${rid}/%`]);
      expect(read.rowCount).toBe(0);
    });
    it('لا وصول للتوقيعات إلا لصاحبتها أو المديرة', async () => {
      await c.query(`insert into storage.objects(bucket_id, name) values ('signatures-stamps', $1)`, [`${owner}/sig1.png`]);
      const t = await as(c, teacherB, `select id from storage.objects where bucket_id = 'signatures-stamps'`);
      expect(t.rowCount).toBe(0);
      const o = await as(c, owner, `select id from storage.objects where bucket_id = 'signatures-stamps'`);
      expect(o.rowCount).toBe(1);
      await expectDenied(as(c, teacherB, `insert into storage.objects(bucket_id, name) values ('signatures-stamps', $1)`, [`${teacherB}/s.png`]), /row-level security/);
    });
  });

  describe('أرقام الهوية', () => {
    it('رقم الهوية لا يراه إلا صاحبته أو من تدير المستخدمات، ولا يُكتب من المتصفح', async () => {
      await c.query(`insert into public.user_identities(profile_id, national_id) values ($1, '1000000011'), ($2, '1000000012')`, [teacherA, teacherB]);
      const a = await as(c, teacherA, `select national_id from public.user_identities`);
      expect(a.rows).toEqual([{ national_id: '1000000011' }]);
      expect((await as(c, owner, `select * from public.user_identities`)).rowCount).toBe(2);
      expect((await as(c, coord, `select * from public.user_identities`)).rowCount).toBe(0);
      await expectDenied(as(c, teacherA, `update public.user_identities set national_id = '1000000099' where profile_id = $1`, [teacherA]), /permission denied/);
      await expectDenied(as(c, owner, `insert into public.user_identities(profile_id, national_id) values ($1, '1000000013')`, [supervisor]), /permission denied/);
      await expectDenied(asAnon(c, `select * from public.user_identities`), /permission denied/);
    });
    it('رقم هوية غير صحيح أو مكرر مرفوض', async () => {
      await expectDenied(c.query(`insert into public.user_identities(profile_id, national_id) values ($1, '3000000000')`, [supervisor]), /check constraint/);
      await expectDenied(c.query(`insert into public.user_identities(profile_id, national_id) values ($1, '1000000011')`, [supervisor]), /duplicate key/);
    });
  });

  describe('المستندات والمؤشرات', () => {
    it('قوالب البرنامج تظهر لمعلمات البرنامج فقط', async () => {
      await as(c, coord, `insert into public.documents(program_id, title, kind, url) values ($1, 'قالب', 'link', 'https://example.org/t')`, [programId]);
      expect((await as(c, teacherA, `select id from public.documents where program_id = $1`, [programId])).rowCount).toBe(1);
      const outsider = await createUser(c, 'teacher', 'غريبة');
      expect((await as(c, outsider, `select id from public.documents where program_id = $1`, [programId])).rowCount).toBe(0);
      await expectDenied(as(c, teacherA, `insert into public.documents(program_id, title, kind, url) values ($1, 'x', 'link', 'https://e.org')`, [programId]), /row-level security/);
    });
    it('المعلمة تضيف لملف إنجازها فقط', async () => {
      await as(c, teacherA, `insert into public.documents(teacher_id, title, kind, url) values ($1, 'شهادة', 'link', 'https://example.org/c')`, [teacherA]);
      await expectDenied(as(c, teacherA, `insert into public.documents(teacher_id, title, kind, url) values ($1, 'x', 'link', 'https://e.org')`, [teacherB]), /row-level security/);
      expect((await as(c, teacherB, `select id from public.documents where teacher_id = $1`, [teacherA])).rowCount).toBe(0);
    });
    it('المسؤولة عن المؤشر تحدّثه وتضيف شاهدًا، وغيرها لا تراه', async () => {
      const ind = (await as(c, coord, `insert into public.evaluation_indicators(number, domain, text, responsible_id) values ('9.9', 'مجال', 'مؤشر اختبار', $1) returning id`, [teacherA])).rows[0].id;
      expect((await as(c, teacherA, `update public.evaluation_indicators set progress = 50 where id = $1`, [ind])).rowCount).toBe(1);
      await as(c, teacherA, `insert into public.indicator_evidence(indicator_id, title, url) values ($1, 'شاهد', 'https://example.org/e')`, [ind]);
      expect((await as(c, teacherB, `select id from public.evaluation_indicators where id = $1`, [ind])).rowCount).toBe(0);
      expect((await as(c, supervisor, `select id from public.indicator_evidence where indicator_id = $1`, [ind])).rowCount).toBe(1);
    });
    it('روابط غير آمنة مرفوضة في قاعدة البيانات', async () => {
      await expectDenied(as(c, coord, `update public.programs set reference_url = 'javascript:alert(1)' where id = $1`, [programId]), /check constraint/);
    });
  });

  describe('الإحصاءات تحترم الصلاحيات', () => {
    it('إحصاءات المعلمة تقتصر على برامجها', async () => {
      const a = (await as(c, teacherA, `select public.dashboard_stats() as s`)).rows[0].s;
      const o = (await as(c, owner, `select public.dashboard_stats() as s`)).rows[0].s;
      expect(a.total_programs).toBeLessThan(o.total_programs);
      expect(o.reports_approved).toBe(1);
      const b = (await as(c, coord, `select public.stats_breakdown(p_teacher => $1) as s`, [teacherA])).rows[0].s;
      expect(b.totals.programs).toBe(1);
    });
    it('تنبيهات المواعيد لا تتكرر', async () => {
      await as(c, teacherB, `select public.refresh_due_notifications()`);
      await as(c, coord, `update public.program_assignments set due_date = current_date - 1 where program_id = $1`, [programB]);
      await as(c, teacherB, `select public.refresh_due_notifications()`);
      await as(c, teacherB, `select public.refresh_due_notifications()`);
      const n = await as(c, teacherB, `select count(*)::int n from public.notifications where kind = 'overdue'`);
      expect(n.rows[0].n).toBe(1);
    });
  });
});
