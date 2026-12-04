-- =====================================================================
-- 0010 — العروض (Views) والإحصاءات والتنبيهات الزمنية
-- كل العروض security_invoker = true حتى تُطبّق RLS للمستخدمة الحالية
-- التصفية تتم في قاعدة البيانات (من المصدر) لا في الواجهة.
-- =====================================================================

drop view if exists public.v_programs cascade;
create view public.v_programs with (security_invoker = true) as
select
  p.id, p.code, p.title, p.program_type, p.status, p.priority, p.start_date, p.end_date, p.start_time,
  p.location, p.occasion, p.is_public, p.expected_beneficiaries, p.reference_url, p.plan_id, p.term_id,
  p.grades, p.stage, p.field_id, p.created_at, p.updated_at,
  f.name  as field_name, f.color as field_color,
  a.lead_teacher_id, lt.full_name as lead_teacher_name, a.due_date as report_due_date, a.assigned_at,
  (select count(*) from public.program_collaborators c where c.program_id = p.id and c.status = 'active')::int as collaborators_count,
  r.id as report_id, r.status as report_status, r.actual_beneficiaries, r.goals_achievement_pct, r.satisfaction,
  r.submitted_at, r.approved_at,
  (select count(*) from public.attachments at where at.report_id = r.id and at.status = 'active')::int as evidence_count,
  case
    when r.status in ('approved', 'archived') then 100
    when r.status = 'recommended' then 85
    when r.status in ('submitted', 'under_review') then 70
    when r.status = 'returned' then 50
    when r.status = 'draft' then 30
    when a.program_id is not null then 10
    else 0 end as progress,
  (a.due_date is not null and a.due_date < current_date
     and coalesce(r.status::text, 'none') in ('none', 'draft', 'returned')) as is_overdue
from public.programs p
left join public.activity_fields f on f.id = p.field_id
left join public.program_assignments a on a.program_id = p.id and a.status = 'active'
left join public.profiles lt on lt.id = a.lead_teacher_id
left join public.execution_reports r on r.program_id = p.id;

drop view if exists public.v_reports cascade;
create view public.v_reports with (security_invoker = true) as
select r.id, r.program_id, r.author_id, r.status, r.version, r.executed_on, r.actual_beneficiaries,
       r.goals_achievement_pct, r.satisfaction, r.submitted_at, r.approved_at, r.updated_at, r.return_reason,
       p.code as program_code, p.title as program_title, p.field_id, f.name as field_name, p.grades,
       au.full_name as author_name, a.due_date as report_due_date,
       (select count(*) from public.attachments at where at.report_id = r.id and at.status = 'active')::int as evidence_count
from public.execution_reports r
join public.programs p on p.id = r.program_id
left join public.activity_fields f on f.id = p.field_id
left join public.profiles au on au.id = r.author_id
left join public.program_assignments a on a.program_id = p.id;

drop view if exists public.v_evidence cascade;
create view public.v_evidence with (security_invoker = true) as
select at.id, at.report_id, at.kind, at.storage_path, at.url, at.display_name, at.caption, at.mime_type, at.size_bytes, at.created_at,
       r.status as report_status, p.id as program_id, p.code as program_code, p.title as program_title,
       p.field_id, f.name as field_name, au.full_name as author_name, r.author_id
from public.attachments at
join public.execution_reports r on r.id = at.report_id
join public.programs p on p.id = r.program_id
left join public.activity_fields f on f.id = p.field_id
left join public.profiles au on au.id = r.author_id
where at.status = 'active';

drop view if exists public.v_indicators cascade;
create view public.v_indicators with (security_invoker = true) as
select i.*, pr.full_name as responsible_name,
       (select count(*) from public.indicator_evidence e where e.indicator_id = i.id and e.status = 'active')::int as evidence_count,
       (select count(*) from public.indicator_programs ip where ip.indicator_id = i.id)::int as programs_count
from public.evaluation_indicators i
left join public.profiles pr on pr.id = i.responsible_id;

grant select on public.v_programs, public.v_reports, public.v_evidence, public.v_indicators to authenticated;
revoke all on public.v_programs, public.v_reports, public.v_evidence, public.v_indicators from anon;

-- ---------- إحصاءات اللوحة الرئيسية (تحترم RLS) ----------
create or replace function public.dashboard_stats(p_from date default null, p_to date default null)
returns jsonb language sql stable security invoker set search_path = '' as $$
  with base as (
    select * from public.v_programs
    where status <> 'archived'
      and (p_from is null or coalesce(start_date, created_at::date) >= p_from)
      and (p_to   is null or coalesce(start_date, created_at::date) <= p_to)
  )
  select jsonb_build_object(
    'total_programs',    (select count(*) from base),
    'upcoming_programs', (select count(*) from base where start_date >= current_date),
    'assigned_programs', (select count(*) from base where lead_teacher_id is not null),
    'executed_programs', (select count(*) from base where report_status in ('approved', 'archived') or status = 'executed'),
    'reports_draft',     (select count(*) from base where report_status = 'draft'),
    'reports_pending',   (select count(*) from base where report_status in ('submitted', 'under_review', 'recommended')),
    'reports_returned',  (select count(*) from base where report_status = 'returned'),
    'reports_approved',  (select count(*) from base where report_status in ('approved', 'archived')),
    'completion_pct',    (select coalesce(round(avg(progress))::int, 0) from base where lead_teacher_id is not null),
    'teachers_count',    (select count(distinct t) from (
                            select lead_teacher_id t from base where lead_teacher_id is not null
                            union select c.teacher_id from public.program_collaborators c join base b on b.id = c.program_id where c.status = 'active') x),
    'beneficiaries',     (select coalesce(sum(actual_beneficiaries), 0) from base where report_status in ('submitted', 'under_review', 'recommended', 'approved', 'archived')),
    'evidence_count',    (select coalesce(sum(evidence_count), 0) from base),
    'by_month', (select coalesce(jsonb_agg(jsonb_build_object('month', m, 'total', t, 'executed', e) order by m), '[]'::jsonb) from (
        select to_char(start_date, 'YYYY-MM') m, count(*) t,
               count(*) filter (where report_status in ('approved', 'archived')) e
        from base where start_date is not null group by 1) q),
    'by_status', (select coalesce(jsonb_agg(jsonb_build_object('status', s, 'count', c)), '[]'::jsonb) from (
        select coalesce(report_status::text, case when lead_teacher_id is null then 'unassigned' else 'assigned' end) s, count(*) c
        from base group by 1) q),
    'top_fields', (select coalesce(jsonb_agg(jsonb_build_object('name', n, 'color', col, 'executed', e, 'total', t) order by e desc, t desc), '[]'::jsonb) from (
        select coalesce(field_name, 'بدون مجال') n, max(field_color) col, count(*) t,
               count(*) filter (where report_status in ('approved', 'archived')) e
        from base group by 1 limit 8) q),
    'upcoming', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'title', title, 'code', code, 'start_date', start_date, 'lead', lead_teacher_name) order by start_date), '[]'::jsonb) from (
        select * from base where start_date between current_date and current_date + 21 order by start_date limit 8) q),
    'overdue', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'title', title, 'code', code, 'due', report_due_date, 'lead', lead_teacher_name, 'report_id', report_id) order by report_due_date), '[]'::jsonb) from (
        select * from base where is_overdue order by report_due_date limit 8) q)
  )
$$;

-- ---------- تقرير إحصائي قابل للتصفية (من المصدر) ----------
create or replace function public.stats_breakdown(
  p_from date default null, p_to date default null, p_teacher uuid default null,
  p_field uuid default null, p_status text default null, p_grade text default null, p_program uuid default null)
returns jsonb language sql stable security invoker set search_path = '' as $$
  with base as (
    select * from public.v_programs v
    where (p_from is null or coalesce(v.start_date, v.created_at::date) >= p_from)
      and (p_to is null or coalesce(v.start_date, v.created_at::date) <= p_to)
      and (p_teacher is null or v.lead_teacher_id = p_teacher
           or exists (select 1 from public.program_collaborators c where c.program_id = v.id and c.teacher_id = p_teacher and c.status = 'active'))
      and (p_field is null or v.field_id = p_field)
      and (p_status is null or coalesce(v.report_status::text, v.status::text) = p_status or v.status::text = p_status)
      and (p_grade is null or p_grade = any(v.grades))
      and (p_program is null or v.id = p_program)
  )
  select jsonb_build_object(
    'totals', (select jsonb_build_object(
        'programs', count(*),
        'executed', count(*) filter (where report_status in ('approved', 'archived')),
        'overdue', count(*) filter (where is_overdue),
        'pending', count(*) filter (where report_status in ('submitted', 'under_review', 'recommended')),
        'beneficiaries', coalesce(sum(actual_beneficiaries) filter (where report_status in ('approved', 'archived')), 0),
        'expected_beneficiaries', coalesce(sum(expected_beneficiaries), 0),
        'evidence', coalesce(sum(evidence_count), 0),
        'avg_achievement', round(avg(goals_achievement_pct)::numeric, 1),
        'avg_satisfaction', round(avg(satisfaction)::numeric, 2)) from base),
    'by_teacher', (select coalesce(jsonb_agg(row_to_json(q) order by q.executed desc, q.total desc), '[]'::jsonb) from (
        select lead_teacher_id as teacher_id, max(lead_teacher_name) as name, count(*) total,
               count(*) filter (where report_status in ('approved', 'archived')) executed,
               count(*) filter (where is_overdue) overdue,
               coalesce(sum(actual_beneficiaries), 0) beneficiaries,
               round(avg(progress))::int progress
        from base where lead_teacher_id is not null group by lead_teacher_id) q),
    'collaboration', (select coalesce(jsonb_agg(row_to_json(q) order by q.programs desc), '[]'::jsonb) from (
        select c.teacher_id, max(pr.full_name) name, count(*) programs
        from public.program_collaborators c join base b on b.id = c.program_id
        join public.profiles pr on pr.id = c.teacher_id
        where c.status = 'active' group by c.teacher_id) q),
    'by_field', (select coalesce(jsonb_agg(row_to_json(q) order by q.total desc), '[]'::jsonb) from (
        select coalesce(field_name, 'بدون مجال') name, count(*) total,
               count(*) filter (where report_status in ('approved', 'archived')) executed,
               coalesce(sum(actual_beneficiaries), 0) beneficiaries
        from base group by 1) q),
    'by_month', (select coalesce(jsonb_agg(row_to_json(q) order by q.month), '[]'::jsonb) from (
        select to_char(coalesce(start_date, created_at::date), 'YYYY-MM') as month, count(*) total,
               count(*) filter (where report_status in ('approved', 'archived')) executed,
               coalesce(sum(actual_beneficiaries), 0) beneficiaries
        from base group by 1) q),
    'by_status', (select coalesce(jsonb_agg(row_to_json(q)), '[]'::jsonb) from (
        select coalesce(report_status::text, status::text) status, count(*) count from base group by 1) q),
    'impact', (select coalesce(jsonb_agg(row_to_json(q)), '[]'::jsonb) from (
        select b.title, b.code, m.tool, m.pre_score, m.post_score,
               case when m.pre_score > 0 and m.post_score is not null
                    then round(((m.post_score - m.pre_score) / m.pre_score * 100)::numeric, 1) end as improvement_pct,
               (select count(*) from public.impact_responses r where r.measurement_id = m.id) responses,
               (select round(avg(r.satisfaction)::numeric, 2) from public.impact_responses r where r.measurement_id = m.id) avg_satisfaction
        from public.impact_measurements m join base b on b.id = m.program_id where m.status = 'active') q)
  )
$$;

-- ---------- توليد تنبيهات قرب الموعد والتأخر (idempotent عبر dedupe_key) ----------
create or replace function public.refresh_due_notifications()
returns int language plpgsql security definer set search_path = '' as $$
declare v_days int; r record; v_count int := 0;
begin
  if not app.is_active_user() and current_user not in ('service_role', 'postgres') then
    raise exception 'غير مصرح' using errcode = '42501';
  end if;
  select report_reminder_days into v_days from public.school_settings where id = 1;
  for r in
    select a.program_id, a.lead_teacher_id, a.due_date, p.title, er.status
    from public.program_assignments a
    join public.programs p on p.id = a.program_id and p.status <> 'archived'
    left join public.execution_reports er on er.program_id = a.program_id
    where a.status = 'active' and a.due_date is not null
      and coalesce(er.status::text, 'none') in ('none', 'draft', 'returned')
      and a.due_date <= current_date + v_days
  loop
    if r.due_date < current_date then
      perform app.notify(r.lead_teacher_id, 'overdue', 'تقرير متأخر', 'تجاوز موعد تقرير: ' || r.title, '/my-tasks',
                         'overdue:' || r.program_id || ':' || r.due_date);
    else
      perform app.notify(r.lead_teacher_id, 'due_soon', 'موعد تقرير قريب', 'موعد تقرير «' || r.title || '» في ' || r.due_date::text, '/my-tasks',
                         'due:' || r.program_id || ':' || r.due_date);
    end if;
    v_count := v_count + 1;
  end loop;
  return v_count;
end $$;

revoke all on function public.dashboard_stats(date, date), public.stats_breakdown(date, date, uuid, uuid, text, text, uuid),
  public.refresh_due_notifications(), public.impact_summary(uuid) from public, anon;
grant execute on function public.dashboard_stats(date, date), public.stats_breakdown(date, date, uuid, uuid, text, text, uuid),
  public.refresh_due_notifications(), public.impact_summary(uuid) to authenticated, service_role;

-- ---------- نسخ برنامج لفصل/سنة أخرى ----------
create or replace function public.duplicate_program(p_program uuid, p_term uuid default null, p_shift_days int default 0)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare v_id uuid;
begin
  if not app.has_perm('programs.manage') then
    raise exception 'لا تملكين صلاحية نسخ البرامج' using errcode = '42501';
  end if;
  insert into public.programs(title, program_type, field_id, plan_id, term_id, description, general_goal, detailed_goals,
    target_group, stage, grades, expected_beneficiaries, start_date, end_date, start_time, location, duration_label,
    resources, budget, success_indicator, impact_tool, reference_url, occasion, is_public, priority, source_program_id)
  select title, program_type, field_id, case when p_term is null then plan_id end, coalesce(p_term, term_id), description,
    general_goal, detailed_goals, target_group, stage, grades, expected_beneficiaries,
    start_date + coalesce(p_shift_days, 0), end_date + coalesce(p_shift_days, 0), start_time, location, duration_label,
    resources, budget, success_indicator, impact_tool, reference_url, occasion, is_public, priority, id
  from public.programs where id = p_program
  returning id into v_id;
  if v_id is null then raise exception 'البرنامج غير موجود' using errcode = 'P0002'; end if;
  return v_id;
end $$;
revoke all on function public.duplicate_program(uuid, uuid, int) from public, anon;
grant execute on function public.duplicate_program(uuid, uuid, int) to authenticated;

-- ---------- نسخ خطة ----------
create or replace function public.duplicate_plan(p_plan uuid, p_term uuid default null)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare v_id uuid;
begin
  if not app.has_perm('plans.manage') then
    raise exception 'لا تملكين صلاحية نسخ الخطط' using errcode = '42501';
  end if;
  insert into public.activity_plans(title, plan_type, term_id, year_label, vision, mission, general_goal, detailed_goals, field_id,
    target_group, need_addressed, success_indicators, responsible_ids, resources, budget, start_date, end_date, status)
  select title || ' (نسخة)', plan_type, coalesce(p_term, term_id), year_label, vision, mission, general_goal, detailed_goals, field_id,
    target_group, need_addressed, success_indicators, responsible_ids, resources, budget, start_date, end_date, 'draft'
  from public.activity_plans where id = p_plan
  returning id into v_id;
  if v_id is null then raise exception 'الخطة غير موجودة' using errcode = 'P0002'; end if;
  return v_id;
end $$;
revoke all on function public.duplicate_plan(uuid, uuid) from public, anon;
grant execute on function public.duplicate_plan(uuid, uuid) to authenticated;
