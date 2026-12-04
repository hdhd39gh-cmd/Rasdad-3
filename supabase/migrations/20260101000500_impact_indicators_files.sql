-- =====================================================================
-- 0005 — قياس الأثر، مؤشرات التقويم الخارجي، مكتبة الملفات
-- =====================================================================

do $$ begin
  create type public.indicator_level as enum ('not_started', 'in_progress', 'completed', 'needs_improvement');
exception when duplicate_object then null; end $$;

-- ---------- قياس الأثر ----------
create table if not exists public.impact_measurements (
  id                  uuid primary key default gen_random_uuid(),
  program_id          uuid not null references public.programs(id) on delete cascade,
  title               text not null check (char_length(title) between 2 and 200),
  tool                public.impact_tool not null default 'survey',
  pre_score           numeric(6,2) check (pre_score between 0 and 100),
  post_score          numeric(6,2) check (post_score between 0 and 100),
  participation_rate  numeric(5,2) check (participation_rate between 0 and 100),
  target_count        int check (target_count >= 0),
  survey_token        uuid not null unique default gen_random_uuid(),
  survey_open         boolean not null default false,
  include_in_report   boolean not null default true,
  notes               text check (char_length(notes) <= 2000),
  status              text not null default 'active' check (status in ('active', 'archived')),
  created_by          uuid references auth.users(id) on delete set null,
  updated_by          uuid references auth.users(id) on delete set null,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);
create index if not exists impact_measurements_program_idx on public.impact_measurements(program_id);

create table if not exists public.impact_questions (
  id              uuid primary key default gen_random_uuid(),
  measurement_id  uuid not null references public.impact_measurements(id) on delete cascade,
  question        text not null check (char_length(question) between 3 and 300),
  qtype           text not null default 'rating' check (qtype in ('rating', 'yesno', 'text')),
  sort_order      int not null default 0,
  status          text not null default 'active' check (status in ('active', 'archived')),
  created_by      uuid references auth.users(id) on delete set null,
  updated_by      uuid references auth.users(id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index if not exists impact_questions_m_idx on public.impact_questions(measurement_id, sort_order);

create table if not exists public.impact_responses (
  id               uuid primary key default gen_random_uuid(),
  measurement_id   uuid not null references public.impact_measurements(id) on delete cascade,
  respondent_type  text not null default 'student' check (respondent_type in ('student', 'parent', 'teacher', 'other')),
  phase            text not null default 'post' check (phase in ('pre', 'post')),
  answers          jsonb not null default '{}'::jsonb check (jsonb_typeof(answers) = 'object' and pg_column_size(answers) < 8000),
  satisfaction     int check (satisfaction between 1 and 5),
  score            numeric(6,2) check (score between 0 and 100),
  status           text not null default 'active' check (status in ('active', 'archived')),
  created_by       uuid references auth.users(id) on delete set null,
  updated_by       uuid references auth.users(id) on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index if not exists impact_responses_m_idx on public.impact_responses(measurement_id);

create or replace function app.can_manage_measurement(p_measurement uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select app.is_staff() or exists (select 1 from public.impact_measurements m
                                   where m.id = p_measurement and app.is_program_lead(m.program_id))
$$;

-- ملخص قياس أثر محسوب في قاعدة البيانات
create or replace function public.impact_summary(p_measurement uuid)
returns jsonb language plpgsql stable security invoker set search_path = '' as $$
declare m public.impact_measurements; v jsonb;
begin
  select * into m from public.impact_measurements where id = p_measurement;
  if not found then return null; end if;
  select jsonb_build_object(
    'responses', count(*),
    'avg_satisfaction', round(avg(satisfaction)::numeric, 2),
    'avg_pre', round(avg(score) filter (where phase = 'pre')::numeric, 2),
    'avg_post', round(avg(score) filter (where phase = 'post')::numeric, 2),
    'satisfaction_dist', (select coalesce(jsonb_object_agg(s, c), '{}'::jsonb) from (
        select satisfaction s, count(*) c from public.impact_responses
        where measurement_id = p_measurement and satisfaction is not null and status = 'active' group by satisfaction) d)
  ) into v
  from public.impact_responses where measurement_id = p_measurement and status = 'active';
  return v || jsonb_build_object('pre_score', m.pre_score, 'post_score', m.post_score, 'participation_rate', m.participation_rate);
end $$;

-- ---------- مؤشرات التقويم الخارجي ----------
create table if not exists public.evaluation_indicators (
  id              uuid primary key default gen_random_uuid(),
  number          text not null check (char_length(number) between 1 and 20),
  standard        text check (char_length(standard) <= 200),
  domain          text not null check (char_length(domain) between 2 and 120),
  text            text not null check (char_length(text) between 3 and 1000),
  requirement     text check (char_length(requirement) <= 2000),
  level           public.indicator_level not null default 'not_started',
  progress        int not null default 0 check (progress between 0 and 100),
  responsible_id  uuid references public.profiles(id) on delete set null,
  due_date        date,
  notes           text check (char_length(notes) <= 2000),
  status          text not null default 'active' check (status in ('active', 'archived')),
  created_by      uuid references auth.users(id) on delete set null,
  updated_by      uuid references auth.users(id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (number)
);

create table if not exists public.indicator_programs (
  indicator_id  uuid not null references public.evaluation_indicators(id) on delete cascade,
  program_id    uuid not null references public.programs(id) on delete cascade,
  created_by    uuid references auth.users(id) on delete set null,
  created_at    timestamptz not null default now(),
  primary key (indicator_id, program_id)
);

-- ---------- مكتبة ملفات النشاط ----------
create table if not exists public.folders (
  id           uuid primary key default gen_random_uuid(),
  parent_id    uuid references public.folders(id) on delete cascade,
  name         text not null check (char_length(name) between 2 and 120),
  description  text check (char_length(description) <= 500),
  icon         text not null default 'folder' check (icon ~ '^[a-z\-]{2,40}$'),
  sort_order   int not null default 0,
  is_template  boolean not null default false,
  teacher_visible boolean not null default true,
  status       text not null default 'active' check (status in ('active', 'archived')),
  created_by   uuid references auth.users(id) on delete set null,
  updated_by   uuid references auth.users(id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create unique index if not exists folders_name_parent_uidx on public.folders(coalesce(parent_id, '00000000-0000-0000-0000-000000000000'::uuid), name);

create table if not exists public.documents (
  id            uuid primary key default gen_random_uuid(),
  folder_id     uuid references public.folders(id) on delete set null,
  teacher_id    uuid references public.profiles(id) on delete cascade,  -- ملف إنجاز المعلمة
  indicator_id  uuid references public.evaluation_indicators(id) on delete set null,
  plan_id       uuid references public.activity_plans(id) on delete cascade,     -- مرفقات الخطة
  program_id    uuid references public.programs(id) on delete cascade,           -- قوالب ومرفقات البرنامج
  title         text not null check (char_length(title) between 1 and 200),
  kind          text not null check (kind in ('file', 'link')),
  storage_path  text check (storage_path is null or storage_path ~ '^[a-z]+/[0-9a-f\-]{36}/[0-9a-f\-]{36}/[A-Za-z0-9_\-]+\.[a-z0-9]{2,5}$'),
  url           text check (url is null or url ~* '^https://[^\s<>"]+$'),
  mime_type     text check (char_length(mime_type) <= 100),
  size_bytes    bigint check (size_bytes >= 0),
  description   text check (char_length(description) <= 1000),
  status        text not null default 'active' check (status in ('active', 'archived')),
  created_by    uuid references auth.users(id) on delete set null,
  updated_by    uuid references auth.users(id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  check ((kind = 'link' and url is not null) or (kind = 'file' and storage_path is not null))
);
create index if not exists documents_folder_idx on public.documents(folder_id) where status = 'active';
create index if not exists documents_teacher_idx on public.documents(teacher_id);
create index if not exists documents_plan_idx on public.documents(plan_id) where plan_id is not null;
create index if not exists documents_program_idx on public.documents(program_id) where program_id is not null;

create table if not exists public.indicator_evidence (
  id             uuid primary key default gen_random_uuid(),
  indicator_id   uuid not null references public.evaluation_indicators(id) on delete cascade,
  title          text not null check (char_length(title) between 2 and 200),
  report_id      uuid references public.execution_reports(id) on delete cascade,
  attachment_id  uuid references public.attachments(id) on delete cascade,
  document_id    uuid references public.documents(id) on delete cascade,
  url            text check (url is null or url ~* '^https://[^\s<>"]+$'),
  status         text not null default 'active' check (status in ('active', 'archived')),
  created_by     uuid references auth.users(id) on delete set null,
  updated_by     uuid references auth.users(id) on delete set null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  check (num_nonnulls(report_id, attachment_id, document_id, url) >= 1)
);
create index if not exists indicator_evidence_ind_idx on public.indicator_evidence(indicator_id);

-- تحديث تاريخ المؤشر عند إضافة شاهد
create or replace function app.touch_indicator()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.evaluation_indicators set updated_at = now() where id = coalesce(new.indicator_id, old.indicator_id);
  return coalesce(new, old);
end $$;
drop trigger if exists trg_touch_indicator on public.indicator_evidence;
create trigger trg_touch_indicator after insert or update or delete on public.indicator_evidence for each row execute function app.touch_indicator();

do $$
declare t text;
begin
  foreach t in array array['impact_measurements', 'impact_questions', 'impact_responses', 'evaluation_indicators', 'folders', 'documents', 'indicator_evidence'] loop
    execute format('drop trigger if exists trg_touch on public.%I', t);
    execute format('create trigger trg_touch before update on public.%I for each row execute function app.touch()', t);
    execute format('drop trigger if exists trg_created_by on public.%I', t);
    execute format('create trigger trg_created_by before insert on public.%I for each row execute function app.set_created_by()', t);
  end loop;
  foreach t in array array['impact_measurements', 'evaluation_indicators', 'folders', 'documents', 'indicator_evidence', 'indicator_programs'] loop
    execute format('drop trigger if exists trg_audit on public.%I', t);
    execute format('create trigger trg_audit after insert or update or delete on public.%I for each row execute function app.audit()', t);
  end loop;
end $$;
grant execute on all functions in schema app to authenticated, service_role;
