-- =====================================================================
-- 0006 — رموز الدخول، محاولات الدخول، حدود المعدل، حالة الإعداد الأول
-- هذه الجداول لا تُقرأ من المتصفح إطلاقًا (عدا قراءة المديرة لبيانات وصفية للرموز)،
-- وتُدار من Edge Functions باستخدام service_role.
-- =====================================================================

create table if not exists public.access_codes (
  id            uuid primary key default gen_random_uuid(),
  profile_id    uuid not null references public.profiles(id) on delete cascade,
  code_hash     text not null unique check (code_hash ~ '^[0-9a-f]{64}$'),  -- SHA-256 مع ملح سري (pepper)، لا يُخزن الرمز نفسه
  code_hint     text not null check (char_length(code_hint) <= 8),          -- آخر محرفين فقط للتعرف
  expires_at    timestamptz not null,
  revoked_at    timestamptz,
  last_used_at  timestamptz,
  use_count     int not null default 0,
  status        text not null default 'active' check (status in ('active', 'revoked', 'expired')),
  created_by    uuid references auth.users(id) on delete set null,
  updated_by    uuid references auth.users(id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index if not exists access_codes_profile_idx on public.access_codes(profile_id) where status = 'active';

create table if not exists public.login_attempts (
  id              bigint generated always as identity primary key,
  identifier_hash text not null,           -- تجزئة المعرّف (بريد أو بادئة رمز) لا قيمته
  kind            text not null check (kind in ('password', 'code', 'setup')),
  success         boolean not null,
  ip_hash         text,
  profile_id      uuid references public.profiles(id) on delete set null,
  created_at      timestamptz not null default now()
);
create index if not exists login_attempts_ident_idx on public.login_attempts(identifier_hash, created_at desc);
create index if not exists login_attempts_ip_idx on public.login_attempts(ip_hash, created_at desc);

create table if not exists public.rate_limits (
  key           text primary key,
  window_start  timestamptz not null default now(),
  count         int not null default 0
);

create table if not exists public.setup_state (
  id            smallint primary key default 1 check (id = 1),
  completed_at  timestamptz,
  owner_id      uuid references auth.users(id) on delete set null
);
insert into public.setup_state(id) values (1) on conflict do nothing;

-- عداد حد المعدل الذري بنافذة زمنية ثابتة
create or replace function public.rate_limit_hit(p_key text, p_limit int, p_window_seconds int)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_count int;
begin
  insert into public.rate_limits as rl(key, window_start, count) values (p_key, now(), 1)
  on conflict (key) do update set
    count = case when rl.window_start < now() - make_interval(secs => p_window_seconds) then 1 else rl.count + 1 end,
    window_start = case when rl.window_start < now() - make_interval(secs => p_window_seconds) then now() else rl.window_start end
  returning count into v_count;
  return v_count <= p_limit;
end $$;

-- حالة القفل التدريجي: بعد N محاولات فاشلة متتالية يقفل base دقيقة، ثم يتضاعف حتى 24 ساعة
create or replace function public.login_lock_status(p_identifier_hash text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_max int; v_base int; v_fails int; v_last timestamptz; v_last_success timestamptz; v_minutes int; v_until timestamptz;
begin
  select max_login_attempts, lockout_base_minutes into v_max, v_base from public.school_settings where id = 1;
  select max(created_at) into v_last_success from public.login_attempts
   where identifier_hash = p_identifier_hash and success;
  select count(*), max(created_at) into v_fails, v_last from public.login_attempts
   where identifier_hash = p_identifier_hash and not success
     and created_at > coalesce(v_last_success, '-infinity'::timestamptz)
     and created_at > now() - interval '7 days';
  if v_fails < v_max then
    return jsonb_build_object('locked', false, 'failures', v_fails, 'remaining', v_max - v_fails);
  end if;
  v_minutes := least(v_base * power(2, (v_fails - v_max) / v_max)::int, 1440);
  v_until := v_last + make_interval(mins => v_minutes);
  return jsonb_build_object('locked', v_until > now(), 'failures', v_fails, 'until', v_until, 'remaining', 0);
end $$;

revoke all on function public.rate_limit_hit(text, int, int), public.login_lock_status(text) from public, anon, authenticated;
grant execute on function public.rate_limit_hit(text, int, int), public.login_lock_status(text) to service_role;

-- تنظيف دوري (يمكن جدولته عبر pg_cron)
create or replace function public.purge_security_logs()
returns void language sql security definer set search_path = '' as $$
  delete from public.login_attempts where created_at < now() - interval '180 days';
  delete from public.rate_limits where window_start < now() - interval '1 day';
  update public.access_codes set status = 'expired' where status = 'active' and expires_at < now();
$$;
revoke all on function public.purge_security_logs() from public, anon, authenticated;
grant execute on function public.purge_security_logs() to service_role;

do $$
declare t text;
begin
  foreach t in array array['access_codes'] loop
    execute format('drop trigger if exists trg_touch on public.%I', t);
    execute format('create trigger trg_touch before update on public.%I for each row execute function app.touch()', t);
    execute format('drop trigger if exists trg_audit on public.%I', t);
    execute format('create trigger trg_audit after insert or update or delete on public.%I for each row execute function app.audit()', t);
  end loop;
end $$;

-- created_by لجدول ربط المؤشرات بالبرامج
drop trigger if exists trg_created_by on public.indicator_programs;
create trigger trg_created_by before insert on public.indicator_programs for each row execute function app.set_created_by();
