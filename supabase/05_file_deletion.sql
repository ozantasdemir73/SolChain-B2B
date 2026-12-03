-- =====================================================================
-- SolChain B2B · Supabase schema · part 5: delete document files
-- Run after 04_trade.sql, once, in the SQL Editor. Contains no secrets.
--
-- Once a document is verified or rejected, its file is deleted. The
-- result, the dates and the SHA-256 fingerprint stay. Documents decided
-- before this script keep their files.
-- =====================================================================

alter table public.documents add column if not exists delete_file boolean not null default false;
alter table public.documents add column if not exists file_deleted_at timestamptz;

drop view if exists public.documents_v;
create view public.documents_v
with (security_invoker = true) as
  select d.*,
         case when d.status = 'verified' and d.valid_until is not null and d.valid_until < current_date
              then 'expired' else d.status end as effective_status,
         case when d.valid_until is null then null else d.valid_until - current_date end as days_left
  from public.documents d;
grant select on public.documents_v to authenticated;

-- Same as before, plus: the file is now due for deletion.
create or replace function public.verify_document(
  p_id uuid, p_status text, p_method text, p_note text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_platform_admin() then
    raise exception 'only platform admins can verify documents';
  end if;
  if p_status not in ('verified', 'rejected') then
    raise exception 'status must be verified or rejected';
  end if;
  update public.documents
     set status = p_status, verify_method = p_method, verify_note = p_note,
         verified_by = auth.uid(), verified_at = now(), delete_file = true
   where id = p_id;
  if not found then raise exception 'document not found'; end if;
end $$;

-- Admins may delete a file only after its document was decided.
drop policy if exists documents_files_delete on storage.objects;
create policy documents_files_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'documents' and public.is_platform_admin()
         and exists (select 1 from public.documents d where d.file_path = name and d.delete_file));

-- Records the deletion, but only if the file is really gone.
create or replace function public.document_file_deleted(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_platform_admin() then raise exception 'only platform admins'; end if;
  if exists (select 1 from public.documents d join storage.objects o
               on o.bucket_id = 'documents' and o.name = d.file_path where d.id = p_id) then
    raise exception 'file still exists';
  end if;
  update public.documents set file_path = null, file_deleted_at = now()
   where id = p_id and delete_file;
end $$;
revoke execute on function public.document_file_deleted(uuid) from public, anon;
grant  execute on function public.document_file_deleted(uuid) to authenticated;
