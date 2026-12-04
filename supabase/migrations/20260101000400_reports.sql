-- =====================================================================
-- 0004 — تقارير التنفيذ والإصدارات والمراجعة والاعتماد والمرفقات
-- المسار: مسودة ← مرسل ← تحت المراجعة ← (معاد للتعديل | موصى بالاعتماد) ← معتمد ← مؤرشف
-- تقرير واحد فقط لكل برنامج (unique program_id)؛ الإعادة تحدّث نفس التقرير.
-- =====================================================================

do $$ begin
  create type public.report_status as enum ('draft', 'submitted', 'under_review', 'returned', 'recommended', 'approved', 'archived');
exception when duplicate_object then null; end $$;

create table if not exists public.execution_reports (
  id                    uuid primary key default gen_random_uuid(),
  program_id            uuid not null unique references public.programs(id) on delete restrict,
  author_id             uuid not null references public.profiles(id) on delete restrict,
  status                public.report_status not null default 'draft',
  version               int not null default 0,
  executed_on           date,
  executed_time         time,
  location              text check (char_length(location) <= 200),
  executors             text check (char_length(executors) <= 500),
  collaborators_text    text check (char_length(collaborators_text) <= 1000),
  target_group          text check (char_length(target_group) <= 300),
  actual_beneficiaries  int check (actual_beneficiaries between 0 and 100000),
  objectives            text check (char_length(objectives) <= 4000),
  steps                 text check (char_length(steps) <= 6000),
  activities            text check (char_length(activities) <= 4000),
  resources_used        text check (char_length(resources_used) <= 2000),
  results               text check (char_length(results) <= 4000),
  strengths             text check (char_length(strengths) <= 2000),
  challenges            text check (char_length(challenges) <= 2000),
  solutions             text check (char_length(solutions) <= 2000),
  recommendations       text check (char_length(recommendations) <= 2000),
  goals_achievement_pct int check (goals_achievement_pct between 0 and 100),
  impact_tool           public.impact_tool,
  pre_score             numeric(6,2) check (pre_score between 0 and 100),
  post_score            numeric(6,2) check (post_score between 0 and 100),
  satisfaction          int check (satisfaction between 1 and 5),
  declaration           boolean not null default false,
  submitted_at          timestamptz,
  return_reason         text check (char_length(return_reason) <= 2000),
  reviewed_by           uuid references auth.users(id) on delete set null,
  reviewed_at           timestamptz,
  recommended_by        uuid references auth.users(id) on delete set null,
  recommended_at        timestamptz,
  approved_by           uuid references auth.users(id) on delete set null,
  approved_at           timestamptz,
  verification_token    uuid unique,
  created_by            uuid references auth.users(id) on delete set null,
  updated_by            uuid references auth.users(id) on delete set null,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);
create index if not exists execution_reports_author_idx on public.execution_reports(author_id);
create index if not exists execution_reports_status_idx on public.execution_reports(status);

create table if not exists public.report_versions (
  id          uuid primary key default gen_random_uuid(),
  report_id   uuid not null references public.execution_reports(id) on delete cascade,
  version     int not null,
  reason      text not null check (reason in ('submit', 'resubmit', 'approve')),
  snapshot    jsonb not null,
  status      text not null default 'active' check (status in ('active')),
  created_by  uuid references auth.users(id) on delete set null,
  updated_by  uuid references auth.users(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (report_id, version, reason)
);

create table if not exists public.report_reviews (
  id            uuid primary key default gen_random_uuid(),
  report_id     uuid not null references public.execution_reports(id) on delete cascade,
  reviewer_id   uuid references public.profiles(id) on delete set null,
  reviewer_role public.app_role,
  action        text not null check (action in ('start_review', 'return', 'recommend', 'note', 'supervisor_endorse', 'approve', 'archive')),
  notes         text check (char_length(notes) <= 2000),
  version       int,
  status        text not null default 'active' check (status in ('active')),
  created_by    uuid references auth.users(id) on delete set null,
  updated_by    uuid references auth.users(id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index if not exists report_reviews_report_idx on public.report_reviews(report_id, created_at);

create table if not exists public.approvals (
  id              uuid primary key default gen_random_uuid(),
  report_id       uuid not null references public.execution_reports(id) on delete cascade,
  approver_id     uuid references public.profiles(id) on delete set null,
  approver_name   text,
  level           text not null check (level in ('coordinator', 'principal', 'supervisor')),
  decision        text not null check (decision in ('approved', 'returned')),
  signature_path  text,
  stamp_path      text,
  notes           text check (char_length(notes) <= 2000),
  version         int,
  status          text not null default 'active' check (status in ('active', 'superseded')),
  created_by      uuid references auth.users(id) on delete set null,
  updated_by      uuid references auth.users(id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index if not exists approvals_report_idx on public.approvals(report_id);

create table if not exists public.attachments (
  id            uuid primary key default gen_random_uuid(),
  report_id     uuid not null references public.execution_reports(id) on delete cascade,
  kind          text not null check (kind in ('image', 'pdf', 'video', 'link', 'document')),
  storage_path  text check (storage_path is null or storage_path ~ '^[0-9a-f\-]{36}/[0-9a-f\-]{36}/[A-Za-z0-9_\-]+\.[a-z0-9]{2,5}$'),
  url           text check (url is null or url ~* '^https://[^\s<>"]+$'),
  display_name  text check (char_length(display_name) <= 200),
  mime_type     text check (char_length(mime_type) <= 100),
  size_bytes    bigint check (size_bytes >= 0),
  caption       text check (char_length(caption) <= 500),
  sort_order    int not null default 0,
  status        text not null default 'active' check (status in ('active', 'archived')),
  created_by    uuid references auth.users(id) on delete set null,
  updated_by    uuid references auth.users(id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  check ((kind = 'link' and url is not null) or (kind <> 'link' and storage_path is not null))
);
create index if not exists attachments_report_idx on public.attachments(report_id);

-- ---------- دوال صلاحية التقارير ----------
create or replace function app.can_view_report(p_report uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select app.can_read_all()
      or exists (select 1 from public.execution_reports r
                 where r.id = p_report and app.is_active_user()
                   and (r.author_id = auth.uid() or app.is_program_member(r.program_id)))
$$;

create or replace function app.can_edit_report(p_report uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.execution_reports r
                 where r.id = p_report and r.author_id = auth.uid() and app.is_active_user()
                   and r.status in ('draft', 'returned'))
$$;
grant execute on all functions in schema app to authenticated, service_role;

-- ---------- حماية حقول سير العمل من التعديل المباشر ----------
create or replace function app.guard_report()
returns trigger language plpgsql set search_path = '' as $$
begin
  if current_user = 'authenticated' then
    if tg_op = 'INSERT' then
      if new.status <> 'draft' or new.version <> 0 or new.approved_by is not null or new.verification_token is not null then
        raise exception 'يجب إنشاء التقرير كمسودة' using errcode = '42501';
      end if;
    elsif new.status is distinct from old.status or new.version is distinct from old.version
       or new.author_id is distinct from old.author_id or new.program_id is distinct from old.program_id
       or new.approved_by is distinct from old.approved_by or new.approved_at is distinct from old.approved_at
       or new.reviewed_by is distinct from old.reviewed_by or new.recommended_by is distinct from old.recommended_by
       or new.verification_token is distinct from old.verification_token or new.submitted_at is distinct from old.submitted_at
       or new.return_reason is distinct from old.return_reason then
      raise exception 'لا يمكن تغيير حالة التقرير إلا عبر إجراءات المراجعة' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists trg_guard_report on public.execution_reports;
create trigger trg_guard_report before insert or update on public.execution_reports for each row execute function app.guard_report();

-- ---------- الربط بالمشغلات العامة ----------
do $$
declare t text;
begin
  foreach t in array array['execution_reports', 'report_versions', 'report_reviews', 'approvals', 'attachments'] loop
    execute format('drop trigger if exists trg_touch on public.%I', t);
    execute format('create trigger trg_touch before update on public.%I for each row execute function app.touch()', t);
    execute format('drop trigger if exists trg_created_by on public.%I', t);
    execute format('create trigger trg_created_by before insert on public.%I for each row execute function app.set_created_by()', t);
  end loop;
  foreach t in array array['execution_reports', 'attachments', 'approvals'] loop
    execute format('drop trigger if exists trg_audit on public.%I', t);
    execute format('create trigger trg_audit after insert or update or delete on public.%I for each row execute function app.audit()', t);
  end loop;
end $$;

-- تنبيهات الإسناد (الدوال في 0003)
drop trigger if exists trg_on_assignment on public.program_assignments;
create trigger trg_on_assignment after insert or update on public.program_assignments
  for each row execute function app.on_assignment();
drop trigger if exists trg_on_collaborator on public.program_collaborators;
create trigger trg_on_collaborator after insert on public.program_collaborators
  for each row execute function app.on_collaborator();

-- =====================================================================
-- إجراءات سير العمل (RPC) — تتحقق من auth.uid() والدور من قاعدة البيانات
-- =====================================================================

create or replace function app.report_snapshot(p_report uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select to_jsonb(r) || jsonb_build_object(
    'attachments', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'kind', a.kind, 'display_name', a.display_name, 'caption', a.caption, 'url', a.url, 'storage_path', a.storage_path) order by a.sort_order, a.created_at)
                             from public.attachments a where a.report_id = r.id and a.status = 'active'), '[]'::jsonb))
  from public.execution_reports r where r.id = p_report
$$;

-- بدء تقرير لبرنامج مسند (أو إرجاع التقرير الموجود: لا تكرار)
create or replace function public.start_report(p_program uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_prog record;
begin
  if not app.is_program_lead(p_program) then
    raise exception 'هذا البرنامج غير مسند إليك كمنفذة رئيسية' using errcode = '42501';
  end if;
  select id into v_id from public.execution_reports where program_id = p_program;
  if v_id is not null then return v_id; end if;
  select * into v_prog from public.programs where id = p_program;
  if v_prog.status = 'archived' then
    raise exception 'البرنامج مؤرشف' using errcode = '22023';
  end if;
  insert into public.execution_reports(program_id, author_id, executed_on, executed_time, location, target_group, impact_tool, objectives, executors, collaborators_text, created_by)
  values (p_program, auth.uid(), v_prog.start_date, v_prog.start_time, v_prog.location, v_prog.target_group, v_prog.impact_tool,
          concat_ws(E'\n', v_prog.general_goal, array_to_string(v_prog.detailed_goals, E'\n')),
          (select full_name from public.profiles where id = auth.uid()),
          (select string_agg(p.full_name, '، ' order by p.full_name) from public.program_collaborators c
             join public.profiles p on p.id = c.teacher_id where c.program_id = p_program and c.status = 'active'),
          auth.uid())
  returning id into v_id;
  update public.programs set status = 'in_progress' where id = p_program and status in ('draft', 'assigned');
  return v_id;
end $$;

create or replace function public.submit_report(p_report uuid)
returns public.report_status language plpgsql security definer set search_path = '' as $$
declare r public.execution_reports; v_title text;
begin
  select * into r from public.execution_reports where id = p_report for update;
  if not found or r.author_id <> auth.uid() or not app.is_active_user() then
    raise exception 'لا تملكين صلاحية إرسال هذا التقرير' using errcode = '42501';
  end if;
  if r.status not in ('draft', 'returned') then
    raise exception 'لا يمكن إرسال التقرير في حالته الحالية' using errcode = '22023';
  end if;
  if not r.declaration then
    raise exception 'يجب الإقرار بصحة البيانات قبل الإرسال' using errcode = '22023';
  end if;
  if r.executed_on is null or coalesce(trim(r.results), '') = '' or coalesce(trim(r.steps), '') = '' or r.actual_beneficiaries is null then
    raise exception 'أكملي الحقول الأساسية: تاريخ التنفيذ، خطوات التنفيذ، النتائج، عدد المستفيدات' using errcode = '22023';
  end if;
  update public.execution_reports
     set status = 'submitted', version = r.version + 1, submitted_at = now(), return_reason = null
   where id = p_report;
  insert into public.report_versions(report_id, version, reason, snapshot, created_by)
  values (p_report, r.version + 1, case when r.version = 0 then 'submit' else 'resubmit' end, app.report_snapshot(p_report), auth.uid());
  update public.approvals set status = 'superseded' where report_id = p_report and status = 'active';
  select title into v_title from public.programs where id = r.program_id;
  perform app.notify_role('coordinator', 'submitted', 'تقرير جديد بانتظار المراجعة', coalesce(v_title, ''), '/reviews');
  update public.teacher_tasks set status = 'done' where program_id = r.program_id and teacher_id = r.author_id;
  perform app.log('submit_report', 'execution_reports', p_report::text, jsonb_build_object('version', r.version + 1));
  return 'submitted';
end $$;

create or replace function public.start_review(p_report uuid)
returns public.report_status language plpgsql security definer set search_path = '' as $$
declare r public.execution_reports;
begin
  if not app.has_perm('reports.review') then
    raise exception 'لا تملكين صلاحية المراجعة' using errcode = '42501';
  end if;
  select * into r from public.execution_reports where id = p_report for update;
  if not found or r.status <> 'submitted' then
    raise exception 'التقرير ليس بحالة مرسل' using errcode = '22023';
  end if;
  update public.execution_reports set status = 'under_review', reviewed_by = auth.uid(), reviewed_at = now() where id = p_report;
  insert into public.report_reviews(report_id, reviewer_id, reviewer_role, action, version, created_by)
  values (p_report, auth.uid(), app.current_role(), 'start_review', r.version, auth.uid());
  return 'under_review';
end $$;

create or replace function public.return_report(p_report uuid, p_reason text)
returns public.report_status language plpgsql security definer set search_path = '' as $$
declare r public.execution_reports; v_title text;
begin
  if not (app.has_perm('reports.review') or app.has_perm('reports.approve_final')) then
    raise exception 'لا تملكين صلاحية إعادة التقرير' using errcode = '42501';
  end if;
  if p_reason is null or char_length(trim(p_reason)) < 5 then
    raise exception 'اكتبي سبب الإعادة بوضوح (5 أحرف على الأقل)' using errcode = '22023';
  end if;
  select * into r from public.execution_reports where id = p_report for update;
  if not found or r.status not in ('submitted', 'under_review', 'recommended') then
    raise exception 'لا يمكن إعادة التقرير في حالته الحالية' using errcode = '22023';
  end if;
  update public.execution_reports set status = 'returned', return_reason = left(trim(p_reason), 2000),
         reviewed_by = auth.uid(), reviewed_at = now(), recommended_by = null, recommended_at = null
   where id = p_report;
  update public.approvals set status = 'superseded' where report_id = p_report and status = 'active';
  insert into public.report_reviews(report_id, reviewer_id, reviewer_role, action, notes, version, created_by)
  values (p_report, auth.uid(), app.current_role(), 'return', left(trim(p_reason), 2000), r.version, auth.uid());
  select title into v_title from public.programs where id = r.program_id;
  perform app.notify(r.author_id, 'returned', 'أعيد تقريرك للتعديل', coalesce(v_title, '') || ' — ' || left(trim(p_reason), 300), '/reports/' || p_report::text, null);
  update public.teacher_tasks set status = 'pending' where program_id = r.program_id and teacher_id = r.author_id;
  return 'returned';
end $$;

create or replace function public.recommend_report(p_report uuid, p_notes text default null)
returns public.report_status language plpgsql security definer set search_path = '' as $$
declare r public.execution_reports; v_sig text; v_name text; v_title text;
begin
  if not app.has_perm('reports.review') then
    raise exception 'لا تملكين صلاحية التوصية بالاعتماد' using errcode = '42501';
  end if;
  select * into r from public.execution_reports where id = p_report for update;
  if not found or r.status not in ('submitted', 'under_review') then
    raise exception 'لا يمكن التوصية بالاعتماد في الحالة الحالية' using errcode = '22023';
  end if;
  select storage_path into v_sig from public.signatures where profile_id = auth.uid() and kind = 'signature' and is_active;
  select full_name into v_name from public.profiles where id = auth.uid();
  update public.execution_reports set status = 'recommended', recommended_by = auth.uid(), recommended_at = now(),
         reviewed_by = coalesce(reviewed_by, auth.uid()), reviewed_at = coalesce(reviewed_at, now())
   where id = p_report;
  insert into public.approvals(report_id, approver_id, approver_name, level, decision, signature_path, notes, version, created_by)
  values (p_report, auth.uid(), v_name, 'coordinator', 'approved', v_sig, left(p_notes, 2000), r.version, auth.uid());
  insert into public.report_reviews(report_id, reviewer_id, reviewer_role, action, notes, version, created_by)
  values (p_report, auth.uid(), app.current_role(), 'recommend', left(p_notes, 2000), r.version, auth.uid());
  select title into v_title from public.programs where id = r.program_id;
  perform app.notify_role('owner', 'recommended', 'تقرير موصى باعتماده', coalesce(v_title, ''), '/reviews');
  return 'recommended';
end $$;

-- ملاحظة أو اعتماد إشرافي (لا يغير الحالة)
create or replace function public.add_review_note(p_report uuid, p_notes text, p_endorse boolean default false)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid; r public.execution_reports; v_name text;
begin
  if not (app.has_perm('reports.review') or app.has_perm('reports.supervise')) then
    raise exception 'لا تملكين صلاحية إضافة ملاحظات' using errcode = '42501';
  end if;
  if p_notes is null or char_length(trim(p_notes)) < 2 then
    raise exception 'الملاحظة فارغة' using errcode = '22023';
  end if;
  select * into r from public.execution_reports where id = p_report;
  if not found then raise exception 'التقرير غير موجود' using errcode = 'P0002'; end if;
  insert into public.report_reviews(report_id, reviewer_id, reviewer_role, action, notes, version, created_by)
  values (p_report, auth.uid(), app.current_role(), case when p_endorse then 'supervisor_endorse' else 'note' end, left(trim(p_notes), 2000), r.version, auth.uid())
  returning id into v_id;
  if p_endorse and app.has_perm('reports.supervise') then
    select full_name into v_name from public.profiles where id = auth.uid();
    insert into public.approvals(report_id, approver_id, approver_name, level, decision, notes, version, created_by)
    values (p_report, auth.uid(), v_name, 'supervisor', 'approved', left(trim(p_notes), 2000), r.version, auth.uid());
  end if;
  perform app.notify(r.author_id, 'note', 'ملاحظة جديدة على تقريرك', left(trim(p_notes), 300), '/reports/' || p_report::text, null);
  return v_id;
end $$;

-- الاعتماد النهائي: يُستدعى فقط من Edge Function (service_role) بعد التحقق من هوية المستخدمة
create or replace function public.approve_report_final(p_report uuid, p_actor uuid, p_notes text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare r public.execution_reports; v_sig text; v_stamp text; v_name text; v_token uuid := gen_random_uuid(); v_title text;
begin
  if not exists (select 1 from public.profiles p join public.role_permissions rp on rp.role_key = p.role
                 where p.id = p_actor and p.is_active and rp.permission_key = 'reports.approve_final') then
    raise exception 'لا تملكين صلاحية الاعتماد النهائي' using errcode = '42501';
  end if;
  select * into r from public.execution_reports where id = p_report for update;
  if not found or r.status not in ('recommended', 'under_review', 'submitted') then
    raise exception 'لا يمكن اعتماد التقرير في حالته الحالية' using errcode = '22023';
  end if;
  select storage_path into v_sig from public.signatures where profile_id = p_actor and kind = 'signature' and is_active;
  select storage_path into v_stamp from public.signatures where kind = 'stamp' and is_active;
  select full_name into v_name from public.profiles where id = p_actor;
  update public.execution_reports set status = 'approved', approved_by = p_actor, approved_at = now(), verification_token = v_token
   where id = p_report;
  insert into public.approvals(report_id, approver_id, approver_name, level, decision, signature_path, stamp_path, notes, version, created_by)
  values (p_report, p_actor, v_name, 'principal', 'approved', v_sig, v_stamp, left(p_notes, 2000), r.version, p_actor);
  insert into public.report_reviews(report_id, reviewer_id, reviewer_role, action, notes, version, created_by)
  values (p_report, p_actor, 'owner', 'approve', left(p_notes, 2000), r.version, p_actor);
  insert into public.report_versions(report_id, version, reason, snapshot, created_by)
  values (p_report, r.version, 'approve', app.report_snapshot(p_report), p_actor)
  on conflict (report_id, version, reason) do nothing;
  update public.programs set status = 'executed' where id = r.program_id and status <> 'archived';
  select title into v_title from public.programs where id = r.program_id;
  perform app.notify(r.author_id, 'approved', 'تم اعتماد تقريرك', coalesce(v_title, ''), '/reports/' || p_report::text, null);
  insert into public.audit_logs(actor_id, action, table_name, record_id, details)
  values (p_actor, 'approve_report_final', 'execution_reports', p_report::text, jsonb_build_object('version', r.version));
  return v_token;
end $$;

create or replace function public.archive_report(p_report uuid)
returns public.report_status language plpgsql security definer set search_path = '' as $$
begin
  if not app.has_perm('reports.approve_final') then
    raise exception 'لا تملكين صلاحية الأرشفة' using errcode = '42501';
  end if;
  update public.execution_reports set status = 'archived' where id = p_report and status = 'approved';
  if not found then raise exception 'يمكن أرشفة التقارير المعتمدة فقط' using errcode = '22023'; end if;
  insert into public.report_reviews(report_id, reviewer_id, reviewer_role, action, created_by)
  values (p_report, auth.uid(), app.current_role(), 'archive', auth.uid());
  return 'archived';
end $$;

-- التحقق العام من نسخة معتمدة عبر QR: يعيد بيانات مختصرة غير شخصية فقط
create or replace function public.verify_report(p_token uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('valid', true, 'report_id', r.id, 'program_code', p.code, 'program_title', p.title,
                            'version', r.version, 'approved_at', r.approved_at, 'status', r.status)
  from public.execution_reports r join public.programs p on p.id = r.program_id
  where r.verification_token = p_token and r.status in ('approved', 'archived')
$$;

revoke all on function public.approve_report_final(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.approve_report_final(uuid, uuid, text) to service_role;
revoke all on function public.start_report(uuid), public.submit_report(uuid), public.start_review(uuid),
  public.return_report(uuid, text), public.recommend_report(uuid, text), public.add_review_note(uuid, text, boolean),
  public.archive_report(uuid) from public, anon;
grant execute on function public.start_report(uuid), public.submit_report(uuid), public.start_review(uuid),
  public.return_report(uuid, text), public.recommend_report(uuid, text), public.add_review_note(uuid, text, boolean),
  public.archive_report(uuid) to authenticated;
revoke all on function public.verify_report(uuid) from public;
grant execute on function public.verify_report(uuid) to anon, authenticated;
