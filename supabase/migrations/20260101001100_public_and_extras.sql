-- =====================================================================
-- 0011 — دوال عامة محدودة وإضافات
-- =====================================================================

-- اسم المدرسة والمنصة لصفحة الدخول فقط (لا بيانات شخصية)
create or replace function public.public_branding()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('platform_name', platform_name, 'school_name', school_name, 'education_admin', education_admin,
                            'primary_color', primary_color, 'accent_color', accent_color,
                            'setup_completed', (select completed_at is not null from public.setup_state where id = 1))
  from public.school_settings where id = 1
$$;
revoke all on function public.public_branding() from public;
grant execute on function public.public_branding() to anon, authenticated;

-- تعليم كل التنبيهات كمقروءة
create or replace function public.mark_all_notifications_read()
returns int language sql security invoker set search_path = '' as $$
  with u as (update public.notifications set is_read = true where user_id = auth.uid() and not is_read returning 1)
  select count(*)::int from u
$$;
revoke all on function public.mark_all_notifications_read() from public, anon;
grant execute on function public.mark_all_notifications_read() to authenticated;

-- ملخص المؤشرات حسب المجال
create or replace function public.indicators_summary()
returns jsonb language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'total', count(*),
    'avg_progress', coalesce(round(avg(progress))::int, 0),
    'by_level', (select coalesce(jsonb_object_agg(level, c), '{}'::jsonb) from (select level, count(*) c from public.evaluation_indicators where status = 'active' group by level) q),
    'by_domain', (select coalesce(jsonb_agg(row_to_json(q) order by q.domain), '[]'::jsonb) from (
        select domain, count(*) total, round(avg(progress))::int avg_progress,
               count(*) filter (where level = 'completed') completed from public.evaluation_indicators where status = 'active' group by domain) q))
  from public.evaluation_indicators where status = 'active'
$$;
revoke all on function public.indicators_summary() from public, anon;
grant execute on function public.indicators_summary() to authenticated;
