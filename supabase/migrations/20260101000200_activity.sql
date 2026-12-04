-- =====================================================================
-- 0002 — المجالات والخطط والبرامج والإسناد والمهام
-- =====================================================================

do $$ begin
  create type public.plan_status as enum ('draft', 'pending_approval', 'approved', 'archived');
exception when duplicate_object then null; end $$;
do $$ begin
  create type public.program_type as enum ('program', 'initiative', 'occasion', 'competition', 'campaign', 'workshop', 'visit', 'volunteering', 'other');
exception when duplicate_object then null; end $$;
do $$ begin
  create type public.program_status as enum ('draft', 'assigned', 'in_progress', 'executed', 'archived');
exception when duplicate_object then null; end $$;
do $$ begin
  create type public.priority_level as enum ('low', 'medium', 'high');
exception when duplicate_object then null; end $$;
do $$ begin
  create type public.impact_tool as enum ('survey', 'observation', 'pre_post_test', 'interview', 'participation_rate', 'other');
exception when duplicate_object then null; end $$;
do $$ begin
  create type public.occasion_kind as enum ('national', 'international', 'religious', 'school');
exception when duplicate_object then null; end $$;

-- ---------- مجالات النشاط ----------
create table if not exists public.activity_fields (
  id          uuid primary key default gen_random_uuid(),
  name        text not null unique check (char_length(name) between 2 and 80),
  description text check (char_length(description) <= 500),
  color       text not null default '#0f4c5c' check (color ~ '^#[0-9a-fA-F]{6}$'),
  sort_order  int  not null default 0,
  status      text not null default 'active' check (status in ('active', 'archived')),
  created_by  uuid references auth.users(id) on delete set null,
  updated_by  uuid references auth.users(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- ---------- خطط النشاط ----------
create table if not exists public.activity_plans (
  id                  uuid primary key default gen_random_uuid(),
  title               text not null check (char_length(title) between 3 and 200),
  plan_type           text not null default 'term' check (plan_type in ('annual', 'term')),
  term_id             uuid references public.academic_terms(id) on delete set null,
  year_label          text check (char_length(year_label) <= 20),
  vision              text check (char_length(vision) <= 2000),
  mission             text check (char_length(mission) <= 2000),
  general_goal        text check (char_length(general_goal) <= 2000),
  detailed_goals      text[] not null default '{}',
  field_id            uuid references public.activity_fields(id) on delete set null,
  target_group        text check (char_length(target_group) <= 300),
  need_addressed      text check (char_length(need_addressed) <= 2000),
  success_indicators  text[] not null default '{}',
  responsible_ids     uuid[] not null default '{}',
  resources           text check (char_length(resources) <= 2000),
  budget              numeric(12,2) check (budget >= 0),
  start_date          date,
  end_date            date,
  status              public.plan_status not null default 'draft',
  approved_by         uuid references auth.users(id) on delete set null,
  approved_at         timestamptz,
  created_by          uuid references auth.users(id) on delete set null,
  updated_by          uuid references auth.users(id) on delete set null,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  check (end_date is null or start_date is null or end_date >= start_date)
);
create index if not exists activity_plans_term_idx on public.activity_plans(term_id);

-- ---------- البرامج والمناسبات ----------
create sequence if not exists public.program_code_seq;

create table if not exists public.programs (
  id                     uuid primary key default gen_random_uuid(),
  code                   text unique,
  title                  text not null check (char_length(title) between 3 and 200),
  program_type           public.program_type not null default 'program',
  field_id               uuid references public.activity_fields(id) on delete set null,
  plan_id                uuid references public.activity_plans(id) on delete set null,
  term_id                uuid references public.academic_terms(id) on delete set null,
  description            text check (char_length(description) <= 4000),
  general_goal           text check (char_length(general_goal) <= 2000),
  detailed_goals         text[] not null default '{}',
  target_group           text check (char_length(target_group) <= 300),
  stage                  text check (char_length(stage) <= 60),
  grades                 text[] not null default '{}',
  expected_beneficiaries int check (expected_beneficiaries between 0 and 100000),
  start_date             date,
  end_date               date,
  hijri_label            text check (char_length(hijri_label) <= 60),
  start_time             time,
  location               text check (char_length(location) <= 200),
  duration_label         text check (char_length(duration_label) <= 60),
  resources              text check (char_length(resources) <= 2000),
  budget                 numeric(12,2) check (budget >= 0),
  success_indicator      text check (char_length(success_indicator) <= 1000),
  impact_tool            public.impact_tool,
  reference_url          text check (reference_url is null or reference_url ~* '^https://[^\s<>"]+$'),
  occasion               public.occasion_kind,
  is_public              boolean not null default false,
  status                 public.program_status not null default 'draft',
  priority               public.priority_level not null default 'medium',
  source_program_id      uuid references public.programs(id) on delete set null,
  is_bank_template       boolean not null default false,
  created_by             uuid references auth.users(id) on delete set null,
  updated_by             uuid references auth.users(id) on delete set null,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now(),
  check (end_date is null or start_date is null or end_date >= start_date)
);
create index if not exists programs_start_idx on public.programs(start_date);
create index if not exists programs_status_idx on public.programs(status);
create index if not exists programs_field_idx on public.programs(field_id);
create index if not exists programs_plan_idx on public.programs(plan_id);
create index if not exists programs_term_idx on public.programs(term_id);

-- رمز تلقائي PRG-YYYY-0001
create or replace function app.program_code()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.code is null or new.code = '' then
    new.code := 'PRG-' || to_char(coalesce(new.start_date, current_date), 'YYYY') || '-'
                || lpad(nextval('public.program_code_seq')::text, 4, '0');
  end if;
  return new;
end $$;
drop trigger if exists trg_program_code on public.programs;
create trigger trg_program_code before insert on public.programs for each row execute function app.program_code();

-- ---------- إسناد البرنامج (معلمة رئيسية واحدة لكل برنامج) ----------
create table if not exists public.program_assignments (
  program_id      uuid primary key references public.programs(id) on delete cascade,
  lead_teacher_id uuid not null references public.profiles(id) on delete restrict,
  due_date        date,
  notes           text check (char_length(notes) <= 1000),
  status          text not null default 'active' check (status in ('active', 'cancelled')),
  assigned_by     uuid references auth.users(id) on delete set null,
  assigned_at     timestamptz not null default now(),
  created_by      uuid references auth.users(id) on delete set null,
  updated_by      uuid references auth.users(id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index if not exists program_assignments_lead_idx on public.program_assignments(lead_teacher_id);

create table if not exists public.program_collaborators (
  id          uuid primary key default gen_random_uuid(),
  program_id  uuid not null references public.programs(id) on delete cascade,
  teacher_id  uuid not null references public.profiles(id) on delete cascade,
  role_note   text check (char_length(role_note) <= 200),
  status      text not null default 'active' check (status in ('active', 'removed')),
  created_by  uuid references auth.users(id) on delete set null,
  updated_by  uuid references auth.users(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (program_id, teacher_id)
);
create index if not exists program_collaborators_teacher_idx on public.program_collaborators(teacher_id);

-- ---------- مهام المعلمات ----------
create table if not exists public.teacher_tasks (
  id          uuid primary key default gen_random_uuid(),
  teacher_id  uuid not null references public.profiles(id) on delete cascade,
  program_id  uuid references public.programs(id) on delete cascade,
  title       text not null check (char_length(title) between 2 and 200),
  description text check (char_length(description) <= 2000),
  due_date    date,
  status      text not null default 'pending' check (status in ('pending', 'done', 'cancelled')),
  created_by  uuid references auth.users(id) on delete set null,
  updated_by  uuid references auth.users(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists teacher_tasks_teacher_idx on public.teacher_tasks(teacher_id, status);
create unique index if not exists teacher_tasks_program_teacher_uidx on public.teacher_tasks(program_id, teacher_id) where program_id is not null;

-- ---------- دوال العضوية ----------
create or replace function app.is_program_member(p_program uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.program_assignments a
                 where a.program_id = p_program and a.lead_teacher_id = auth.uid() and a.status = 'active')
      or exists (select 1 from public.program_collaborators c
                 where c.program_id = p_program and c.teacher_id = auth.uid() and c.status = 'active')
$$;

create or replace function app.is_program_lead(p_program uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.program_assignments a
                 where a.program_id = p_program and a.lead_teacher_id = auth.uid() and a.status = 'active')
$$;

create or replace function app.can_view_program(p_program uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select app.can_read_all()
      or (app.is_active_user() and (
            app.is_program_member(p_program)
         or exists (select 1 from public.programs p where p.id = p_program and p.is_public and p.status <> 'archived')))
$$;
grant execute on all functions in schema app to authenticated, service_role;

-- ---------- المشغلات ----------
do $$
declare t text;
begin
  foreach t in array array['activity_fields', 'activity_plans', 'programs', 'program_assignments', 'program_collaborators', 'teacher_tasks'] loop
    execute format('drop trigger if exists trg_touch on public.%I', t);
    execute format('create trigger trg_touch before update on public.%I for each row execute function app.touch()', t);
    execute format('drop trigger if exists trg_created_by on public.%I', t);
    execute format('create trigger trg_created_by before insert on public.%I for each row execute function app.set_created_by()', t);
    execute format('drop trigger if exists trg_audit on public.%I', t);
    execute format('create trigger trg_audit after insert or update or delete on public.%I for each row execute function app.audit()', t);
  end loop;
end $$;
