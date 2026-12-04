-- =====================================================================
-- 0003 — التنبيهات الداخلية والتوقيعات والختم
-- لا ترسل المنصة واتساب أو بريدًا خارجيًا؛ التنبيهات داخلية فقط.
-- =====================================================================

create table if not exists public.notifications (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles(id) on delete cascade,
  kind        text not null default 'info' check (kind in ('info', 'assignment', 'due_soon', 'overdue', 'returned', 'approved', 'submitted', 'recommended', 'note')),
  title       text not null check (char_length(title) <= 200),
  body        text check (char_length(body) <= 1000),
  link        text check (link is null or link ~ '^/[A-Za-z0-9/_\-?=&.]*$'),
  dedupe_key  text,
  is_read     boolean not null default false,
  read_at     timestamptz,
  status      text not null default 'active' check (status in ('active', 'archived')),
  created_by  uuid references auth.users(id) on delete set null,
  updated_by  uuid references auth.users(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists notifications_user_idx on public.notifications(user_id, is_read, created_at desc);
create unique index if not exists notifications_dedupe_uidx on public.notifications(user_id, dedupe_key) where dedupe_key is not null;

-- إنشاء تنبيه (للاستخدام من الدوال الآمنة فقط)
create or replace function app.notify(p_user uuid, p_kind text, p_title text, p_body text, p_link text, p_dedupe text default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_user is null then return; end if;
  insert into public.notifications(user_id, kind, title, body, link, dedupe_key, created_by)
  values (p_user, p_kind, left(p_title, 200), left(p_body, 1000), p_link, p_dedupe, auth.uid())
  on conflict (user_id, dedupe_key) where dedupe_key is not null do nothing;
end $$;

-- تنبيه كل من يملكن دورًا معينًا
create or replace function app.notify_role(p_role public.app_role, p_kind text, p_title text, p_body text, p_link text)
returns void language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  for r in select id from public.profiles where role = p_role and is_active loop
    perform app.notify(r.id, p_kind, p_title, p_body, p_link);
  end loop;
end $$;

-- تعليم كمقروء: المستخدم يغير is_read فقط
create or replace function app.guard_notification()
returns trigger language plpgsql set search_path = '' as $$
begin
  if current_user = 'authenticated' then
    if new.user_id is distinct from old.user_id or new.title is distinct from old.title
       or new.body is distinct from old.body or new.link is distinct from old.link or new.kind is distinct from old.kind then
      raise exception 'لا يمكن تعديل محتوى التنبيه' using errcode = '42501';
    end if;
    new.read_at := case when new.is_read then coalesce(old.read_at, now()) else null end;
  end if;
  return new;
end $$;
drop trigger if exists trg_guard_notification on public.notifications;
create trigger trg_guard_notification before update on public.notifications for each row execute function app.guard_notification();

-- ---------- التوقيعات والختم ----------
create table if not exists public.signatures (
  id           uuid primary key default gen_random_uuid(),
  profile_id   uuid not null references public.profiles(id) on delete cascade,
  kind         text not null check (kind in ('signature', 'stamp')),
  storage_path text not null check (storage_path ~ '^[0-9a-f\-]{36}/[A-Za-z0-9_\-]+\.(png|jpg|jpeg|webp)$'),
  label        text check (char_length(label) <= 120),
  is_active    boolean not null default true,
  status       text not null default 'active' check (status in ('active', 'archived')),
  created_by   uuid references auth.users(id) on delete set null,
  updated_by   uuid references auth.users(id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
-- توقيع نشط واحد لكل مستخدمة، وختم نشط واحد للمدرسة
create unique index if not exists signatures_active_sig_uidx on public.signatures(profile_id) where is_active and kind = 'signature';
create unique index if not exists signatures_active_stamp_uidx on public.signatures(kind) where is_active and kind = 'stamp';

do $$
declare t text;
begin
  foreach t in array array['signatures'] loop
    execute format('drop trigger if exists trg_touch on public.%I', t);
    execute format('create trigger trg_touch before update on public.%I for each row execute function app.touch()', t);
    execute format('drop trigger if exists trg_created_by on public.%I', t);
    execute format('create trigger trg_created_by before insert on public.%I for each row execute function app.set_created_by()', t);
    execute format('drop trigger if exists trg_audit on public.%I', t);
    execute format('create trigger trg_audit after insert or update or delete on public.%I for each row execute function app.audit()', t);
  end loop;
end $$;

-- ---------- تنبيهات الإسناد ----------
create or replace function app.on_assignment()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_title text;
begin
  select title into v_title from public.programs where id = new.program_id;
  if tg_op = 'INSERT' or new.lead_teacher_id is distinct from old.lead_teacher_id then
    perform app.notify(new.lead_teacher_id, 'assignment', 'تم إسناد برنامج إليك',
      'البرنامج: ' || coalesce(v_title, '') || coalesce(' — الموعد النهائي للتقرير: ' || new.due_date::text, ''),
      '/my-tasks', null);
    insert into public.teacher_tasks(teacher_id, program_id, title, due_date, created_by)
    values (new.lead_teacher_id, new.program_id, 'تنفيذ البرنامج ورفع تقرير: ' || coalesce(v_title, ''), new.due_date, auth.uid())
    on conflict (program_id, teacher_id) where program_id is not null
      do update set status = 'pending', due_date = excluded.due_date;
    if tg_op = 'UPDATE' then
      update public.teacher_tasks set status = 'cancelled'
        where program_id = new.program_id and teacher_id = old.lead_teacher_id and status = 'pending';
      -- نقل ملكية مسودة التقرير للمعلمة الجديدة
      update public.execution_reports set author_id = new.lead_teacher_id
        where program_id = new.program_id and status in ('draft', 'returned');
    end if;
  elsif new.due_date is distinct from old.due_date then
    update public.teacher_tasks set due_date = new.due_date
      where program_id = new.program_id and teacher_id = new.lead_teacher_id;
  end if;
  update public.programs set status = 'assigned' where id = new.program_id and status = 'draft';
  return new;
end $$;

create or replace function app.on_collaborator()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_title text;
begin
  select title into v_title from public.programs where id = new.program_id;
  perform app.notify(new.teacher_id, 'assignment', 'تمت إضافتك معلمةً متعاونة في برنامج',
    'البرنامج: ' || coalesce(v_title, ''), '/my-tasks', null);
  return new;
end $$;
