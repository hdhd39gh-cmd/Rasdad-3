// خادم Supabase وهمي داخل المتصفح لاختبارات الواجهة (لا اتصال بشبكة حقيقية ولا بيانات حقيقية)
import type { Page, Route } from '@playwright/test';

const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
export function fakeJwt(sub: string) {
  return `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub, role: 'authenticated', aud: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600, email: `${sub}@test.invalid` })}.c2lnbmF0dXJl`;
}

export const TEACHER = { id: '00000000-0000-4000-8000-0000000000a1', full_name: 'المعلمة نورة', role: 'teacher', job_title: 'معلمة', specialty: 'علوم', phone: null, email: null, employee_no: null, is_active: true, created_at: '2026-09-01' };
export const OWNER = { ...TEACHER, id: '00000000-0000-4000-8000-0000000000b1', full_name: 'المديرة هند', role: 'owner', job_title: 'مديرة المدرسة' };
export const SETTINGS = {
  id: 1, platform_name: 'منصة إدارة النشاط المدرسي', school_name: 'المدرسة الابتدائية التجريبية', education_admin: 'إدارة تعليم تجريبية', stage: 'ابتدائية', school_type: 'بنات',
  current_term_id: 't1', principal_name: 'المديرة هند', coordinator_name: 'رائدة النشاط', ministry_logo_path: null, school_logo_path: null, primary_color: '#0f4c5c', accent_color: '#b08d57',
  max_upload_mb: 10, max_video_mb: 40, session_timeout_minutes: 240, max_login_attempts: 5, lockout_base_minutes: 15, access_code_valid_days: 90, report_reminder_days: 3,
  pdf_show_stamp: true, pdf_show_qr: true, pdf_footer_text: 'وثيقة تجريبية', allow_teacher_collab_edit: false, status_labels: {}, program_types: [],
};
export const PROGRAM_ROW = {
  id: 'p1', code: 'PRG-2026-0001', title: 'اليوم الوطني السعودي', program_type: 'occasion', status: 'executed', priority: 'high', start_date: '2026-09-23', end_date: null, start_time: null,
  location: 'الساحة', occasion: 'national', is_public: false, expected_beneficiaries: 300, reference_url: 'https://ien.edu.sa', plan_id: null, term_id: 't1', grades: ['1'], field_id: 'f1',
  field_name: 'المجال الوطني', field_color: '#0f4c5c', lead_teacher_id: TEACHER.id, lead_teacher_name: TEACHER.full_name, report_due_date: '2026-09-30', assigned_at: '2026-09-01',
  collaborators_count: 1, report_id: 'r1', report_status: 'approved', actual_beneficiaries: 280, goals_achievement_pct: 90, satisfaction: 5, evidence_count: 0, progress: 100, is_overdue: false,
};
export const PROGRAM = { ...PROGRAM_ROW, description: 'فعاليات احتفالية', general_goal: 'تعزيز الانتماء', detailed_goals: ['التعريف بالتوحيد'], target_group: 'جميع الطالبات', stage: 'ابتدائي', hijri_label: null, duration_label: 'يوم', resources: null, budget: null, success_indicator: null, impact_tool: 'survey', created_at: '2026-09-01', updated_at: '2026-09-01' };
export const REPORT = {
  id: 'r1', program_id: 'p1', author_id: TEACHER.id, status: 'approved', version: 2, executed_on: '2026-09-23', executed_time: '08:00:00', location: 'الساحة', executors: TEACHER.full_name,
  collaborators_text: 'المعلمة سارة', target_group: 'جميع الطالبات', actual_beneficiaries: 280, objectives: 'تعزيز الانتماء الوطني', steps: 'إذاعة صباحية ثم فقرات ومسابقات وطنية '.repeat(8),
  activities: 'مسابقات وأناشيد', resources_used: 'أعلام', results: 'مشاركة واسعة وتفاعل كبير '.repeat(6), strengths: 'التنظيم', challenges: 'ضيق الوقت', solutions: 'جدولة مبكرة', recommendations: 'التوسع',
  goals_achievement_pct: 90, impact_tool: 'survey', pre_score: 60, post_score: 85, satisfaction: 5, declaration: true, submitted_at: '2026-09-24T08:00:00Z', return_reason: null,
  approved_at: '2026-09-26T08:00:00Z', approved_by: OWNER.id, recommended_at: '2026-09-25T08:00:00Z', verification_token: '11111111-2222-4333-8444-555555555555', updated_at: '2026-09-26', created_at: '2026-09-23',
};

type Who = typeof TEACHER | typeof OWNER;

export async function mockSupabase(page: Page, opts: { who?: Who; perms?: string[]; loginFails?: boolean; firstRun?: boolean } = {}) {
  const who = opts.who ?? TEACHER;
  const json = (route: Route, body: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
  // العمليات الحساسة على خادم الموقع نفسه (/api)
  await page.route('**/api/**', async (route) => {
    const p = new URL(route.request().url()).pathname;
    if (p === '/api/password-login') {
      return opts.loginFails ? json(route, { error: 'رقم الهوية أو كلمة المرور غير صحيحة (المتبقي 4 محاولات)', code: 'invalid_credentials' }, 401)
        : json(route, { session: { access_token: fakeJwt(who.id), refresh_token: 'refresh-token' } });
    }
    if (p === '/api/activate') return json(route, { session: { access_token: fakeJwt(who.id), refresh_token: 'refresh-token' } });
    if (p === '/api/bootstrap-admin') return json(route, { completed: !opts.firstRun });
    return json(route, { error: 'غير موجود' }, 404);
  });
  await page.route('http://localhost:54399/**', async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const p = url.pathname;
    // وظائف Supabase (Edge Functions) للموقع الثابت
    if (p === '/functions/v1/password-login') {
      return opts.loginFails ? json(route, { error: 'رقم الهوية أو كلمة المرور غير صحيحة (المتبقي 4 محاولات)', code: 'invalid_credentials' }, 401)
        : json(route, { session: { access_token: fakeJwt(who.id), refresh_token: 'refresh-token' } });
    }
    if (p === '/functions/v1/activate') return json(route, { session: { access_token: fakeJwt(who.id), refresh_token: 'refresh-token' } });
    if (p === '/functions/v1/bootstrap-admin') return json(route, { completed: !opts.firstRun });
    const single = (req.headers()['accept'] ?? '').includes('vnd.pgrst.object');
    const one = (o: unknown) => json(route, single ? o : [o]);
    if (p === '/auth/v1/user') return json(route, { id: who.id, aud: 'authenticated', role: 'authenticated', email: `${who.id}@test.invalid`, app_metadata: {}, user_metadata: {}, created_at: '2026-01-01' });
    if (p.startsWith('/auth/v1/logout')) return route.fulfill({ status: 204 });
    if (p === '/rest/v1/rpc/public_branding') return json(route, { platform_name: SETTINGS.platform_name, school_name: SETTINGS.school_name, education_admin: SETTINGS.education_admin, setup_completed: !opts.firstRun });
    if (p === '/rest/v1/rpc/refresh_due_notifications') return json(route, 0);
    if (p === '/rest/v1/profiles') return url.searchParams.get('id') ? one(who) : json(route, [TEACHER, OWNER]);
    if (p === '/rest/v1/role_permissions') return json(route, (opts.perms ?? []).map((k) => ({ permission_key: k })));
    if (p === '/rest/v1/school_settings') return one(SETTINGS);
    if (p === '/rest/v1/academic_terms') return json(route, [{ id: 't1', year_label: '1448هـ', term_label: 'الفصل الدراسي الأول', start_date: '2026-08-23', end_date: '2026-12-31', is_current: true }]);
    if (p === '/rest/v1/activity_fields') return json(route, [{ id: 'f1', name: 'المجال الوطني', color: '#0f4c5c', description: null, sort_order: 1, status: 'active' }]);
    if (p === '/rest/v1/v_programs') return json(route, [PROGRAM_ROW]);
    if (p === '/rest/v1/programs') return one(PROGRAM);
    if (p === '/rest/v1/execution_reports') return one(REPORT);
    if (p === '/rest/v1/approvals') return json(route, [
      { id: 'a1', report_id: 'r1', approver_id: 'c1', approver_name: 'رائدة النشاط', level: 'coordinator', decision: 'approved', signature_path: null, stamp_path: null, notes: null, version: 2, status: 'active', created_at: '2026-09-25T08:00:00Z' },
      { id: 'a2', report_id: 'r1', approver_id: OWNER.id, approver_name: OWNER.full_name, level: 'principal', decision: 'approved', signature_path: null, stamp_path: null, notes: null, version: 2, status: 'active', created_at: '2026-09-26T08:00:00Z' },
    ]);
    if (p === '/rest/v1/rpc/dashboard_stats') return json(route, { total_programs: 8, upcoming_programs: 3, assigned_programs: 5, executed_programs: 2, reports_draft: 1, reports_pending: 1, reports_returned: 1, reports_approved: 2, completion_pct: 55, teachers_count: 4, beneficiaries: 560, evidence_count: 12, by_month: [{ month: '2026-09', total: 3, executed: 2 }], by_status: [{ status: 'approved', count: 2 }], top_fields: [], upcoming: [], overdue: [] });
    return json(route, []);
  });
}
