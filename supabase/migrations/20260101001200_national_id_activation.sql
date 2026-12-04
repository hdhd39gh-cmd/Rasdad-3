-- =====================================================================
-- 0012 — الدخول برقم الهوية وكلمة المرور + رموز تفعيل الحسابات (مثل منصة مدار)
-- رقم الهوية في جدول مستقل لا يقرؤه إلا من يدير المستخدمات أو صاحبته نفسها.
-- =====================================================================

create table if not exists public.user_identities (
  profile_id   uuid primary key references public.profiles(id) on delete cascade,
  national_id  text not null unique check (national_id ~ '^[12][0-9]{9}$'),
  status       text not null default 'active' check (status in ('active')),
  created_by   uuid references auth.users(id) on delete set null,
  updated_by   uuid references auth.users(id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

alter table public.profiles add column if not exists activated_at timestamptz;

-- رمز التفعيل يصبح «مستخدم» بعد التفعيل
alter table public.access_codes drop constraint if exists access_codes_status_check;
alter table public.access_codes add constraint access_codes_status_check check (status in ('active', 'revoked', 'expired', 'used'));

alter table public.user_identities enable row level security;
revoke all on public.user_identities from anon;
revoke insert, update, delete, truncate on public.user_identities from authenticated;
grant select on public.user_identities to authenticated;
grant all on public.user_identities to service_role;
select app.drop_policies('user_identities');
create policy identities_read on public.user_identities for select to authenticated
  using (profile_id = auth.uid() or app.has_perm('users.manage'));
-- الإنشاء والتعديل من الخادم فقط (service_role)

drop trigger if exists trg_touch on public.user_identities;
create trigger trg_touch before update on public.user_identities for each row execute function app.touch();
drop trigger if exists trg_audit on public.user_identities;
create trigger trg_audit after insert or update or delete on public.user_identities for each row execute function app.audit();
