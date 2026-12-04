-- =====================================================================
-- 0007 — سياسات أمان الصفوف (RLS) لكل جدول
-- المبدأ: anon لا يصل لأي بيانات؛ الصلاحيات تُحسب من profiles عبر auth.uid()
-- ولا يُعتمد على أي دور مرسل من المتصفح.
-- =====================================================================

-- تفعيل RLS على كل الجداول وسحب صلاحيات anon
do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;
revoke all on sequence public.program_code_seq from anon;
grant usage on sequence public.program_code_seq to authenticated, service_role;

-- جداول الأمان: لا وصول للمتصفح إطلاقًا
revoke all on public.login_attempts, public.rate_limits, public.setup_state from authenticated;

-- أداة لإعادة إنشاء السياسة بأمان (قابلية إعادة التشغيل)
create or replace function app.drop_policies(p_table text)
returns void language plpgsql set search_path = '' as $$
declare r record;
begin
  for r in select policyname from pg_policies where schemaname = 'public' and tablename = p_table loop
    execute format('drop policy if exists %I on public.%I', r.policyname, p_table);
  end loop;
end $$;

-- ---------- roles / permissions / role_permissions ----------
select app.drop_policies('roles');
create policy roles_read on public.roles for select to authenticated using (app.is_active_user());
create policy roles_owner_update on public.roles for update to authenticated using (app.has_perm('users.manage')) with check (app.has_perm('users.manage'));

select app.drop_policies('permissions');
create policy permissions_read on public.permissions for select to authenticated using (app.is_active_user());

select app.drop_policies('role_permissions');
create policy role_permissions_read on public.role_permissions for select to authenticated using (app.is_active_user());
-- المديرة تعدل صلاحيات الأدوار الأخرى فقط (لا تعدل صلاحيات المالك حتى لا تقفل نفسها)
create policy role_permissions_insert on public.role_permissions for insert to authenticated
  with check (app.has_perm('users.manage') and role_key <> 'owner');
create policy role_permissions_delete on public.role_permissions for delete to authenticated
  using (app.has_perm('users.manage') and role_key <> 'owner');

-- ---------- profiles ----------
select app.drop_policies('profiles');
create policy profiles_read on public.profiles for select to authenticated using (app.is_active_user());
-- المستخدمة تعدل بياناتها غير الحساسة (الدور والحالة محميان بمشغل)
create policy profiles_self_update on public.profiles for update to authenticated
  using (id = auth.uid() and app.is_active_user()) with check (id = auth.uid());
-- الإدارة الكاملة (إنشاء/تفعيل) عبر Edge Function manage-users بصلاحية service_role
create policy profiles_admin_update on public.profiles for update to authenticated
  using (app.has_perm('users.manage')) with check (app.has_perm('users.manage'));

-- ---------- academic_terms / school_settings ----------
select app.drop_policies('academic_terms');
create policy terms_read on public.academic_terms for select to authenticated using (app.is_active_user());
create policy terms_write on public.academic_terms for all to authenticated
  using (app.has_perm('settings.manage')) with check (app.has_perm('settings.manage'));

select app.drop_policies('school_settings');
create policy settings_read on public.school_settings for select to authenticated using (app.is_active_user());
create policy settings_update on public.school_settings for update to authenticated
  using (app.has_perm('settings.manage')) with check (app.has_perm('settings.manage'));

-- ---------- audit_logs ----------
select app.drop_policies('audit_logs');
create policy audit_read on public.audit_logs for select to authenticated using (app.has_perm('audit.read'));
revoke insert, update, delete on public.audit_logs from authenticated;

-- ---------- activity_fields ----------
select app.drop_policies('activity_fields');
create policy fields_read on public.activity_fields for select to authenticated using (app.is_active_user());
create policy fields_write on public.activity_fields for all to authenticated
  using (app.has_perm('programs.manage')) with check (app.has_perm('programs.manage'));

-- ---------- activity_plans ----------
select app.drop_policies('activity_plans');
create policy plans_read on public.activity_plans for select to authenticated
  using (app.can_read_all() or (app.is_active_user() and status = 'approved'));
create policy plans_insert on public.activity_plans for insert to authenticated
  with check (app.has_perm('plans.manage') and (status in ('draft', 'pending_approval') or app.has_perm('plans.approve')));
create policy plans_update on public.activity_plans for update to authenticated
  using (app.has_perm('plans.manage'))
  with check (app.has_perm('plans.manage') and (status in ('draft', 'pending_approval', 'archived') or app.has_perm('plans.approve')));
create policy plans_delete on public.activity_plans for delete to authenticated
  using (app.has_perm('plans.manage') and status = 'draft');

-- ---------- programs ----------
select app.drop_policies('programs');
create policy programs_read on public.programs for select to authenticated using (app.can_view_program(id));
create policy programs_insert on public.programs for insert to authenticated with check (app.has_perm('programs.manage'));
create policy programs_update on public.programs for update to authenticated
  using (app.has_perm('programs.manage')) with check (app.has_perm('programs.manage'));
-- لا حذف للبرامج التي لها تقارير (قيد FK restrict)؛ الأرشفة هي البديل
create policy programs_delete on public.programs for delete to authenticated
  using (app.has_perm('programs.manage') and status = 'draft');

-- ---------- program_assignments / program_collaborators ----------
select app.drop_policies('program_assignments');
create policy assignments_read on public.program_assignments for select to authenticated
  using (app.can_read_all() or lead_teacher_id = auth.uid() or app.is_program_member(program_id));
create policy assignments_write on public.program_assignments for all to authenticated
  using (app.has_perm('programs.assign')) with check (app.has_perm('programs.assign'));

select app.drop_policies('program_collaborators');
create policy collaborators_read on public.program_collaborators for select to authenticated
  using (app.can_read_all() or app.is_program_member(program_id));
create policy collaborators_write on public.program_collaborators for all to authenticated
  using (app.has_perm('programs.assign')) with check (app.has_perm('programs.assign'));

-- ---------- teacher_tasks ----------
select app.drop_policies('teacher_tasks');
create policy tasks_read on public.teacher_tasks for select to authenticated
  using (teacher_id = auth.uid() or app.can_read_all());
create policy tasks_staff_write on public.teacher_tasks for all to authenticated
  using (app.has_perm('programs.assign')) with check (app.has_perm('programs.assign'));
create policy tasks_self_update on public.teacher_tasks for update to authenticated
  using (teacher_id = auth.uid() and app.is_active_user()) with check (teacher_id = auth.uid());

-- ---------- notifications ----------
select app.drop_policies('notifications');
create policy notifications_own on public.notifications for select to authenticated using (user_id = auth.uid());
create policy notifications_own_update on public.notifications for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy notifications_own_delete on public.notifications for delete to authenticated using (user_id = auth.uid());
revoke insert on public.notifications from authenticated;

-- ---------- signatures ----------
select app.drop_policies('signatures');
create policy signatures_read on public.signatures for select to authenticated
  using (profile_id = auth.uid() or app.has_perm('signatures.manage'));
create policy signatures_self_write on public.signatures for insert to authenticated
  with check ((profile_id = auth.uid() and kind = 'signature' and app.has_perm('signatures.own'))
              or app.has_perm('signatures.manage'));
create policy signatures_update on public.signatures for update to authenticated
  using ((profile_id = auth.uid() and kind = 'signature' and app.has_perm('signatures.own')) or app.has_perm('signatures.manage'))
  with check ((profile_id = auth.uid() and kind = 'signature' and app.has_perm('signatures.own')) or app.has_perm('signatures.manage'));
create policy signatures_delete on public.signatures for delete to authenticated using (app.has_perm('signatures.manage'));

-- ---------- execution_reports ----------
select app.drop_policies('execution_reports');
create policy reports_read on public.execution_reports for select to authenticated using (app.can_view_report(id));
-- الإنشاء عبر start_report فقط (لا سياسة insert)، والتعديل للكاتبة في المسودة/المعاد فقط
create policy reports_author_update on public.execution_reports for update to authenticated
  using (author_id = auth.uid() and status in ('draft', 'returned') and app.is_active_user())
  with check (author_id = auth.uid() and status in ('draft', 'returned'));
create policy reports_delete_draft on public.execution_reports for delete to authenticated
  using ((author_id = auth.uid() and status = 'draft' and version = 0) or (app.is_owner() and status = 'draft'));

select app.drop_policies('report_versions');
create policy versions_read on public.report_versions for select to authenticated using (app.can_view_report(report_id));
revoke insert, update, delete on public.report_versions from authenticated;

select app.drop_policies('report_reviews');
create policy reviews_read on public.report_reviews for select to authenticated using (app.can_view_report(report_id));
revoke insert, update, delete on public.report_reviews from authenticated;

select app.drop_policies('approvals');
create policy approvals_read on public.approvals for select to authenticated using (app.can_view_report(report_id));
revoke insert, update, delete on public.approvals from authenticated;

select app.drop_policies('attachments');
create policy attachments_read on public.attachments for select to authenticated using (app.can_view_report(report_id));
create policy attachments_insert on public.attachments for insert to authenticated with check (app.can_edit_report(report_id));
create policy attachments_update on public.attachments for update to authenticated
  using (app.can_edit_report(report_id)) with check (app.can_edit_report(report_id));
create policy attachments_delete on public.attachments for delete to authenticated using (app.can_edit_report(report_id));

-- ---------- قياس الأثر ----------
select app.drop_policies('impact_measurements');
create policy impact_read on public.impact_measurements for select to authenticated using (app.can_view_program(program_id));
create policy impact_insert on public.impact_measurements for insert to authenticated
  with check (app.is_staff() or app.is_program_lead(program_id));
create policy impact_update on public.impact_measurements for update to authenticated
  using (app.is_staff() or app.is_program_lead(program_id)) with check (app.is_staff() or app.is_program_lead(program_id));
create policy impact_delete on public.impact_measurements for delete to authenticated using (app.is_staff());

select app.drop_policies('impact_questions');
create policy iq_read on public.impact_questions for select to authenticated
  using (exists (select 1 from public.impact_measurements m where m.id = measurement_id and app.can_view_program(m.program_id)));
create policy iq_write on public.impact_questions for all to authenticated
  using (app.can_manage_measurement(measurement_id)) with check (app.can_manage_measurement(measurement_id));

select app.drop_policies('impact_responses');
create policy ir_read on public.impact_responses for select to authenticated
  using (exists (select 1 from public.impact_measurements m where m.id = measurement_id and app.can_view_program(m.program_id)));
-- إدخال النتائج يدويًا من المنفذة أو الإدارة؛ الاستبانة العامة تمر عبر Edge Function
create policy ir_insert on public.impact_responses for insert to authenticated with check (app.can_manage_measurement(measurement_id));
create policy ir_delete on public.impact_responses for delete to authenticated using (app.can_manage_measurement(measurement_id));

-- ---------- المؤشرات ----------
select app.drop_policies('evaluation_indicators');
create policy ind_read on public.evaluation_indicators for select to authenticated
  using (app.can_read_all() or responsible_id = auth.uid());
create policy ind_write on public.evaluation_indicators for all to authenticated
  using (app.has_perm('indicators.manage')) with check (app.has_perm('indicators.manage'));
-- المسؤولة عن المؤشر تحدّث المستوى والنسبة والملاحظات
create policy ind_responsible_update on public.evaluation_indicators for update to authenticated
  using (responsible_id = auth.uid() and app.is_active_user()) with check (responsible_id = auth.uid());

select app.drop_policies('indicator_programs');
create policy indp_read on public.indicator_programs for select to authenticated
  using (app.can_read_all() or exists (select 1 from public.evaluation_indicators i where i.id = indicator_id and i.responsible_id = auth.uid()));
create policy indp_write on public.indicator_programs for all to authenticated
  using (app.has_perm('indicators.manage')) with check (app.has_perm('indicators.manage'));

select app.drop_policies('indicator_evidence');
create policy inde_read on public.indicator_evidence for select to authenticated
  using (app.can_read_all() or exists (select 1 from public.evaluation_indicators i where i.id = indicator_id and i.responsible_id = auth.uid()));
create policy inde_write on public.indicator_evidence for insert to authenticated
  with check (app.has_perm('indicators.manage')
              or exists (select 1 from public.evaluation_indicators i where i.id = indicator_id and i.responsible_id = auth.uid()));
create policy inde_update on public.indicator_evidence for update to authenticated
  using (app.has_perm('indicators.manage')) with check (app.has_perm('indicators.manage'));
create policy inde_delete on public.indicator_evidence for delete to authenticated using (app.has_perm('indicators.manage'));

-- ---------- المجلدات والمستندات ----------
select app.drop_policies('folders');
create policy folders_read on public.folders for select to authenticated
  using (app.can_read_all() or (app.is_active_user() and teacher_visible and status = 'active'));
create policy folders_write on public.folders for all to authenticated
  using (app.has_perm('folders.manage')) with check (app.has_perm('folders.manage'));

select app.drop_policies('documents');
create policy documents_read on public.documents for select to authenticated
  using (app.can_read_all()
         or teacher_id = auth.uid()
         or (program_id is not null and app.can_view_program(program_id))
         or (indicator_id is not null and exists (select 1 from public.evaluation_indicators i where i.id = indicator_id and i.responsible_id = auth.uid()))
         or (teacher_id is null and indicator_id is null and plan_id is null and program_id is null and status = 'active' and app.is_active_user()
             and exists (select 1 from public.folders f where f.id = folder_id and f.teacher_visible and f.status = 'active')));
create policy documents_insert on public.documents for insert to authenticated
  with check (app.has_perm('documents.upload')
              or (teacher_id = auth.uid() and folder_id is null and indicator_id is null and plan_id is null and program_id is null and app.is_active_user())
              or (indicator_id is not null and teacher_id is null and folder_id is null
                  and exists (select 1 from public.evaluation_indicators i where i.id = indicator_id and i.responsible_id = auth.uid())));
create policy documents_update on public.documents for update to authenticated
  using (app.has_perm('documents.upload') or (teacher_id = auth.uid() and app.is_active_user()))
  with check (app.has_perm('documents.upload') or (teacher_id = auth.uid() and folder_id is null and indicator_id is null and plan_id is null and program_id is null));
create policy documents_delete on public.documents for delete to authenticated using (app.has_perm('folders.manage'));

-- ---------- access_codes: قراءة البيانات الوصفية فقط للمديرة؛ لا يُسمح بقراءة code_hash ----------
select app.drop_policies('access_codes');
revoke all on public.access_codes from authenticated;
grant select (id, profile_id, code_hint, expires_at, revoked_at, last_used_at, use_count, status, created_at) on public.access_codes to authenticated;
create policy codes_read on public.access_codes for select to authenticated using (app.has_perm('codes.manage') or profile_id = auth.uid());
