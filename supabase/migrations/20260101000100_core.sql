-- =====================================================================
-- 0001 — النواة: الأدوار والصلاحيات والملفات الشخصية والإعدادات والتدقيق
-- قابل لإعادة التشغيل (idempotent): يستخدم IF NOT EXISTS و CREATE OR REPLACE
-- المشروع لمدرسة واحدة داخل مشروع Supabase مستقل؛ لا يوجد school_id.
-- =====================================================================

create extension if not exists pgcrypto with schema extensions;

create schema if not exists app;
grant usage on schema app to authenticated, service_role;

-- ---------- الأنواع ----------
do $$ begin
  create type public.app_role as enum ('owner', 'coordinator', 'teacher', 'supervisor');
exception when duplicate_object then null; end $$;

-- ---------- الأدوار والصلاحيات ----------
create table if not exists public.roles (
  key         public.app_role primary key,
  name_ar     text not null,
  description text,
  sort_order  int  not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table if not exists public.permissions (
  key         text primary key check (key ~ '^[a-z_]+\.[a-z_]+$'),
  name_ar     text not null,
  category    text not null default 'عام',
  created_at  timestamptz not null default now()
);

create table if not exists public.role_permissions (
  role_key       public.app_role not null references public.roles(key) on delete cascade,
  permission_key text not null references public.permissions(key) on delete cascade,
  created_at     timestamptz not null default now(),
  primary key (role_key, permission_key)
);

-- ---------- الملفات الشخصية ----------
create table if not exists public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  full_name   text not null check (char_length(full_name) between 2 and 120),
  role        public.app_role not null default 'teacher' references public.roles(key),
  job_title   text check (char_length(job_title) <= 120),
  specialty   text check (char_length(specialty) <= 120),
  phone       text check (phone is null or phone ~ '^[0-9+ ]{7,20}$'),
  email       text check (email is null or char_length(email) <= 254),
  employee_no text check (char_length(employee_no) <= 30),
  is_active   boolean not null default true,
  status      text not null default 'active' check (status in ('active', 'disabled')),
  created_by  uuid references auth.users(id) on delete set null,
  updated_by  uuid references auth.users(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists profiles_role_idx on public.profiles(role) where is_active;
create unique index if not exists profiles_employee_no_uidx on public.profiles(employee_no) where employee_no is not null;

-- ---------- الفصول الدراسية ----------
create table if not exists public.academic_terms (
  id          uuid primary key default gen_random_uuid(),
  year_label  text not null check (char_length(year_label) between 4 and 20),
  term_label  text not null check (char_length(term_label) between 2 and 40),
  start_date  date not null,
  end_date    date not null,
  is_current  boolean not null default false,
  status      text not null default 'active' check (status in ('active', 'archived')),
  created_by  uuid references auth.users(id) on delete set null,
  updated_by  uuid references auth.users(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  check (end_date >= start_date)
);
create unique index if not exists academic_terms_one_current on public.academic_terms(is_current) where is_current;

-- ---------- إعدادات المدرسة (صف واحد) ----------
create table if not exists public.school_settings (
  id                        smallint primary key default 1 check (id = 1),
  platform_name             text not null default 'منصة إدارة النشاط المدرسي',
  school_name               text not null default 'المدرسة الابتدائية',
  education_admin           text not null default 'الإدارة العامة للتعليم',
  stage                     text not null default 'ابتدائية',
  school_type               text not null default 'بنات',
  current_term_id           uuid references public.academic_terms(id) on delete set null,
  principal_name            text,
  coordinator_name          text,
  ministry_logo_path        text,
  school_logo_path          text,
  primary_color             text not null default '#0f4c5c' check (primary_color ~ '^#[0-9a-fA-F]{6}$'),
  accent_color              text not null default '#b08d57' check (accent_color ~ '^#[0-9a-fA-F]{6}$'),
  max_upload_mb             int  not null default 10 check (max_upload_mb between 1 and 50),
  max_video_mb              int  not null default 40 check (max_video_mb between 1 and 200),
  session_timeout_minutes   int  not null default 240 check (session_timeout_minutes between 15 and 43200),
  max_login_attempts        int  not null default 5 check (max_login_attempts between 3 and 20),
  lockout_base_minutes      int  not null default 15 check (lockout_base_minutes between 1 and 1440),
  access_code_valid_days    int  not null default 90 check (access_code_valid_days between 1 and 365),
  report_reminder_days      int  not null default 3 check (report_reminder_days between 1 and 30),
  pdf_show_stamp            boolean not null default true,
  pdf_show_qr               boolean not null default true,
  pdf_footer_text           text default 'وثيقة صادرة إلكترونيًا من منصة إدارة النشاط المدرسي',
  allow_teacher_collab_edit boolean not null default false,
  status_labels             jsonb not null default '{}'::jsonb,
  program_types             jsonb not null default '[]'::jsonb,
  updated_by                uuid references auth.users(id) on delete set null,
  created_at                timestamptz not null default now(),
  updated_at                timestamptz not null default now()
);
insert into public.school_settings (id) values (1) on conflict (id) do nothing;

-- ---------- سجل التدقيق ----------
create table if not exists public.audit_logs (
  id          bigint generated always as identity primary key,
  actor_id    uuid references auth.users(id) on delete set null,
  action      text not null,
  table_name  text,
  record_id   text,
  details     jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now()
);
create index if not exists audit_logs_created_idx on public.audit_logs(created_at desc);
create index if not exists audit_logs_record_idx on public.audit_logs(table_name, record_id);
create index if not exists audit_logs_actor_idx on public.audit_logs(actor_id);

-- =====================================================================
-- الدوال المساعدة (SECURITY DEFINER + search_path فارغ لمنع الاختطاف)
-- =====================================================================
create or replace function app.current_role()
returns public.app_role language sql stable security definer set search_path = '' as $$
  select p.role from public.profiles p where p.id = auth.uid() and p.is_active
$$;

create or replace function app.has_perm(p_key text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles p
    join public.role_permissions rp on rp.role_key = p.role
    where p.id = auth.uid() and p.is_active and rp.permission_key = p_key
  )
$$;

create or replace function app.is_owner()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(app.current_role() = 'owner', false)
$$;

-- المديرة والمنسقة
create or replace function app.is_staff()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(app.current_role() in ('owner', 'coordinator'), false)
$$;

-- من يقرأ كل البيانات التشغيلية: المديرة والمنسقة والمشرفة
create or replace function app.can_read_all()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(app.current_role() in ('owner', 'coordinator', 'supervisor'), false)
$$;

create or replace function app.is_active_user()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_active)
$$;

-- تحويل نص إلى uuid بأمان (لمسارات التخزين)
create or replace function app.try_uuid(p text)
returns uuid language plpgsql immutable set search_path = '' as $$
begin
  return p::uuid;
exception when others then
  return null;
end $$;

grant execute on all functions in schema app to authenticated, service_role;

-- ---------- updated_at و updated_by تلقائيًا ----------
create or replace function app.touch()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  if auth.uid() is not null then
    begin
      new.updated_by := auth.uid();
    exception when undefined_column then null;
    end;
  end if;
  return new;
end $$;

-- created_by تلقائيًا
create or replace function app.set_created_by()
returns trigger language plpgsql set search_path = '' as $$
begin
  if auth.uid() is not null then
    new.created_by := auth.uid();
  end if;
  return new;
end $$;

-- ---------- تدقيق عام: يسجل أسماء الحقول المعدلة فقط وقيم الحالة، دون بيانات شخصية ----------
create or replace function app.audit()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_old jsonb := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) else null end;
  v_new jsonb := case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) else null end;
  v_changed text[];
  v_details jsonb := '{}'::jsonb;
  v_id text;
begin
  v_id := coalesce(v_new ->> 'id', v_old ->> 'id', v_new ->> 'program_id', v_old ->> 'program_id');
  if tg_op = 'UPDATE' then
    select array_agg(k order by k) into v_changed
    from jsonb_object_keys(v_new) k
    where k not in ('updated_at', 'updated_by') and (v_new -> k) is distinct from (v_old -> k);
    if v_changed is null then
      return new;
    end if;
    v_details := jsonb_build_object('changed', to_jsonb(v_changed));
  end if;
  -- قيم آمنة مختصرة مفيدة للمتابعة
  if coalesce(v_new, v_old) ? 'status' then
    v_details := v_details || jsonb_build_object('status', coalesce(v_new ->> 'status', v_old ->> 'status'));
    if tg_op = 'UPDATE' and (v_old ->> 'status') is distinct from (v_new ->> 'status') then
      v_details := v_details || jsonb_build_object('from_status', v_old ->> 'status');
    end if;
  end if;
  if coalesce(v_new, v_old) ? 'lead_teacher_id' then
    v_details := v_details || jsonb_build_object('lead_teacher_id', coalesce(v_new ->> 'lead_teacher_id', v_old ->> 'lead_teacher_id'));
  end if;
  if coalesce(v_new, v_old) ? 'program_id' then
    v_details := v_details || jsonb_build_object('program_id', coalesce(v_new ->> 'program_id', v_old ->> 'program_id'));
  end if;
  if coalesce(v_new, v_old) ? 'teacher_id' then
    v_details := v_details || jsonb_build_object('teacher_id', coalesce(v_new ->> 'teacher_id', v_old ->> 'teacher_id'));
  end if;
  if coalesce(v_new, v_old) ? 'title' then
    v_details := v_details || jsonb_build_object('title', left(coalesce(v_new ->> 'title', v_old ->> 'title'), 120));
  end if;
  insert into public.audit_logs(actor_id, action, table_name, record_id, details)
  values (auth.uid(), lower(tg_op), tg_table_name, v_id, v_details);
  return coalesce(new, old);
end $$;

-- تسجيل عملية يدوية من الدوال
create or replace function app.log(p_action text, p_table text, p_record text, p_details jsonb default '{}'::jsonb)
returns void language sql security definer set search_path = '' as $$
  insert into public.audit_logs(actor_id, action, table_name, record_id, details)
  values (auth.uid(), p_action, p_table, p_record, coalesce(p_details, '{}'::jsonb));
$$;

-- ---------- حماية الحقول الحساسة في profiles من التعديل المباشر ----------
create or replace function app.guard_profile()
returns trigger language plpgsql set search_path = '' as $$
begin
  -- الطلبات المباشرة من المتصفح تعمل بدور authenticated؛ الدوال الآمنة والوظائف الطرفية لا
  if current_user = 'authenticated' then
    if new.role is distinct from old.role or new.is_active is distinct from old.is_active
       or new.status is distinct from old.status or new.id is distinct from old.id then
      raise exception 'لا يمكن تعديل الدور أو حالة الحساب إلا من لوحة إدارة المستخدمين' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

-- ---------- ربط المشغلات ----------
do $$
declare t text;
begin
  foreach t in array array['roles', 'profiles', 'academic_terms', 'school_settings'] loop
    execute format('drop trigger if exists trg_touch on public.%I', t);
    execute format('create trigger trg_touch before update on public.%I for each row execute function app.touch()', t);
  end loop;
  foreach t in array array['profiles', 'academic_terms', 'school_settings', 'role_permissions'] loop
    execute format('drop trigger if exists trg_audit on public.%I', t);
    execute format('create trigger trg_audit after insert or update or delete on public.%I for each row execute function app.audit()', t);
  end loop;
  foreach t in array array['academic_terms'] loop
    execute format('drop trigger if exists trg_created_by on public.%I', t);
    execute format('create trigger trg_created_by before insert on public.%I for each row execute function app.set_created_by()', t);
  end loop;
end $$;

drop trigger if exists trg_guard_profile on public.profiles;
create trigger trg_guard_profile before update on public.profiles for each row execute function app.guard_profile();

-- فصل واحد حالي فقط
create or replace function app.single_current_term()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.is_current then
    update public.academic_terms set is_current = false where id <> new.id and is_current;
  end if;
  return new;
end $$;
drop trigger if exists trg_single_current on public.academic_terms;
create trigger trg_single_current before insert or update of is_current on public.academic_terms
  for each row when (new.is_current) execute function app.single_current_term();
