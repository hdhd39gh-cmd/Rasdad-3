-- =====================================================================
-- 0009 — التخزين: Buckets خاصة وسياسات RLS على storage.objects
-- المسارات مبنية على المعرفات (uuid) لا على اسم الملف الأصلي:
--   report-evidence:   {report_id}/{user_id}/{random}.{ext}
--   activity-documents: library/{folder_id}/{user_id}/{random}.{ext}
--                       teacher/{teacher_id}/{user_id}/{random}.{ext}
--                       indicator/{indicator_id}/{user_id}/{random}.{ext}
--                       plan/{plan_id}/{user_id}/{random}.{ext} ، program/{program_id}/{user_id}/{random}.{ext}
--   signatures-stamps: {profile_id}/{random}.{ext}
--   school-branding:   logos/{random}.{ext}
-- العرض عبر روابط موقعة قصيرة العمر فقط؛ لا وصول عام.
-- =====================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('report-evidence',    'report-evidence',    false, 52428800,
     array['image/jpeg','image/png','image/webp','application/pdf','video/mp4','video/webm','video/quicktime']),
  ('activity-documents', 'activity-documents', false, 26214400,
     array['image/jpeg','image/png','image/webp','application/pdf',
           'application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document',
           'application/vnd.ms-excel','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
           'application/vnd.ms-powerpoint','application/vnd.openxmlformats-officedocument.presentationml.presentation']),
  ('signatures-stamps',  'signatures-stamps',  false, 2097152, array['image/png','image/jpeg','image/webp']),
  ('school-branding',    'school-branding',    false, 2097152, array['image/png','image/jpeg','image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

do $$
declare r record;
begin
  for r in select policyname from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname like 'sap_%' loop
    execute format('drop policy if exists %I on storage.objects', r.policyname);
  end loop;
end $$;

-- ----- report-evidence -----
create policy sap_evidence_read on storage.objects for select to authenticated
  using (bucket_id = 'report-evidence' and app.can_view_report(app.try_uuid((storage.foldername(name))[1])));
create policy sap_evidence_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'report-evidence'
              and app.can_edit_report(app.try_uuid((storage.foldername(name))[1]))
              and (storage.foldername(name))[2] = auth.uid()::text);
create policy sap_evidence_delete on storage.objects for delete to authenticated
  using (bucket_id = 'report-evidence'
         and app.can_edit_report(app.try_uuid((storage.foldername(name))[1]))
         and (storage.foldername(name))[2] = auth.uid()::text);

-- ----- activity-documents -----
create policy sap_docs_read on storage.objects for select to authenticated
  using (bucket_id = 'activity-documents' and exists (
    select 1 from public.documents d where d.storage_path = name));   -- RLS جدول documents يحدد من يرى
create policy sap_docs_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'activity-documents'
              and (storage.foldername(name))[3] = auth.uid()::text
              and (
                ((storage.foldername(name))[1] in ('library', 'indicator', 'plan', 'program') and app.has_perm('documents.upload'))
                or ((storage.foldername(name))[1] = 'indicator' and exists (
                      select 1 from public.evaluation_indicators i
                      where i.id = app.try_uuid((storage.foldername(name))[2]) and i.responsible_id = auth.uid()))
                or ((storage.foldername(name))[1] = 'teacher' and (storage.foldername(name))[2] = auth.uid()::text)
              ));
create policy sap_docs_delete on storage.objects for delete to authenticated
  using (bucket_id = 'activity-documents' and (app.has_perm('folders.manage') or (storage.foldername(name))[3] = auth.uid()::text));

-- ----- signatures-stamps -----
-- القراءة: صاحبة التوقيع، أو مديرة التوقيعات، أو من يملك عرض تقرير معتمد يحمل هذا التوقيع/الختم
create policy sap_sig_read on storage.objects for select to authenticated
  using (bucket_id = 'signatures-stamps' and (
    (storage.foldername(name))[1] = auth.uid()::text
    or app.has_perm('signatures.manage')
    or exists (select 1 from public.approvals a
               where (a.signature_path = name or a.stamp_path = name) and a.status = 'active'
                 and app.can_view_report(a.report_id))));
create policy sap_sig_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'signatures-stamps' and (
    ((storage.foldername(name))[1] = auth.uid()::text and app.has_perm('signatures.own'))
    or app.has_perm('signatures.manage')));
create policy sap_sig_delete on storage.objects for delete to authenticated
  using (bucket_id = 'signatures-stamps' and app.has_perm('signatures.manage'));

-- ----- school-branding -----
create policy sap_brand_read on storage.objects for select to authenticated
  using (bucket_id = 'school-branding' and app.is_active_user());
create policy sap_brand_write on storage.objects for insert to authenticated
  with check (bucket_id = 'school-branding' and app.has_perm('settings.manage'));
create policy sap_brand_delete on storage.objects for delete to authenticated
  using (bucket_id = 'school-branding' and app.has_perm('settings.manage'));
