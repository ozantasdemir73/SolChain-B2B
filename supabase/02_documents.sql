-- =====================================================================
-- SolChain B2B · Supabase schema · part 2: documents and verification
-- Run after schema.sql, once, in Supabase → SQL Editor. Contains no secrets.
--
-- What it adds
--   platform_admins     SolChain staff who may verify documents
--   documents           certificates and reports a company uploads
--                       (activity certificate, SGK no-debt letter, tax
--                       certificate, TSE / ISO certificate, lab report...)
--   labs                accredited laboratories (TÜRKAK number)
--   payment_providers   banks and licensed payment institutions
--   storage bucket      "documents" (private) for the uploaded files
--
-- Rules
--   A company can upload documents but can never mark its own document
--   as verified. Only a platform admin can, through verify_document(),
--   after checking the official source (e-Devlet barcode check, TSE
--   certificate query, TÜRKAK list...). Lab and payment provider lists
--   start empty: only real, checked entries should be added.
-- =====================================================================

-- ---------- platform admins ------------------------------------------

create table if not exists public.platform_admins (
  user_id     uuid primary key references auth.users(id) on delete cascade,
  created_at  timestamptz not null default now()
);
alter table public.platform_admins enable row level security;
revoke all on public.platform_admins from anon, authenticated;

create or replace function public.is_platform_admin()
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (select 1 from public.platform_admins where user_id = auth.uid())
$$;
revoke execute on function public.is_platform_admin() from public, anon;
grant  execute on function public.is_platform_admin() to authenticated;

-- ---------- documents ------------------------------------------------

create table if not exists public.documents (
  id             uuid primary key default gen_random_uuid(),
  company_id     uuid not null references public.companies(id) on delete cascade,
  supplier_name  text,            -- null: the company's own document; otherwise the supplier it belongs to
  doc_type       text not null check (doc_type in (
                   'activity_certificate', 'sgk_no_debt', 'tax_certificate',
                   'tse_certificate', 'iso_certificate', 'lab_report',
                   'accreditation', 'bank_guarantee', 'other')),
  issuer         text not null check (char_length(issuer) between 2 and 120),
  doc_no         text check (char_length(doc_no) <= 80),
  barcode        text check (char_length(barcode) <= 80),   -- e-Devlet barcode, if any
  issued_on      date,
  valid_until    date,
  file_path      text,            -- path in the "documents" storage bucket
  file_sha256    text check (file_sha256 ~ '^[0-9a-f]{64}$'),
  status         text not null default 'pending'
                 check (status in ('pending', 'verified', 'rejected')),
  verify_method  text check (verify_method in
                   ('manual', 'edevlet_barcode', 'tse_query', 'turkak_list', 'issuer_contact', 'api')),
  verify_note    text,
  verified_by    uuid references auth.users(id),
  verified_at    timestamptz,
  tx_signature   text,
  network        text not null default 'simulation'
                 check (network in ('simulation', 'devnet', 'mainnet')),
  created_by     uuid references auth.users(id) default auth.uid(),
  created_at     timestamptz not null default now(),
  check (valid_until is null or issued_on is null or valid_until >= issued_on)
);
create index if not exists documents_company_idx on public.documents(company_id);
create index if not exists documents_status_idx  on public.documents(status);

alter table public.documents enable row level security;

drop policy if exists documents_select on public.documents;
create policy documents_select on public.documents
  for select to authenticated
  using (company_id = public.my_company_id() or public.is_platform_admin());

-- New documents always start as pending and unverified.
drop policy if exists documents_insert on public.documents;
create policy documents_insert on public.documents
  for insert to authenticated
  with check (
    company_id = public.my_company_id()
    and status = 'pending'
    and verified_by is null and verified_at is null and verify_method is null
  );

-- The uploader may attach the on-chain signature of the file hash, nothing else.
drop policy if exists documents_update_tx on public.documents;
create policy documents_update_tx on public.documents
  for update to authenticated
  using (company_id = public.my_company_id() and status = 'pending')
  with check (company_id = public.my_company_id() and status = 'pending'
              and verified_by is null and verified_at is null and verify_method is null);

grant select, insert on public.documents to authenticated;
grant update (tx_signature, network) on public.documents to authenticated;

-- Effective status: a verified document past its end date counts as expired.
create or replace view public.documents_v
with (security_invoker = true) as
  select d.*,
         case when d.status = 'verified' and d.valid_until is not null and d.valid_until < current_date
              then 'expired' else d.status end as effective_status,
         case when d.valid_until is null then null else d.valid_until - current_date end as days_left
  from public.documents d;
grant select on public.documents_v to authenticated;

-- Only platform admins verify or reject, and every decision is recorded.
create or replace function public.verify_document(
  p_id      uuid,
  p_status  text,
  p_method  text,
  p_note    text default null
)
returns void
language plpgsql security definer
set search_path = public
as $$
begin
  if not public.is_platform_admin() then
    raise exception 'only platform admins can verify documents';
  end if;
  if p_status not in ('verified', 'rejected') then
    raise exception 'status must be verified or rejected';
  end if;
  update public.documents
     set status = p_status, verify_method = p_method, verify_note = p_note,
         verified_by = auth.uid(), verified_at = now()
   where id = p_id;
  if not found then
    raise exception 'document not found';
  end if;
end
$$;
revoke execute on function public.verify_document(uuid, text, text, text) from public, anon;
grant  execute on function public.verify_document(uuid, text, text, text) to authenticated;

-- ---------- reference lists (start empty) ----------------------------

create table if not exists public.labs (
  id             uuid primary key default gen_random_uuid(),
  name           text not null,
  turkak_no      text,                 -- accreditation number, e.g. AB-0000-T
  city           text,
  scope          text,                 -- tests it is accredited for
  valid_until    date,
  source_url     text,                 -- where it was checked
  created_at     timestamptz not null default now()
);

create table if not exists public.payment_providers (
  id             uuid primary key default gen_random_uuid(),
  name           text not null,
  kind           text not null check (kind in ('bank', 'payment_institution', 'e_money_institution')),
  license_ref    text,                 -- licence reference from the regulator's public list
  services       text[] not null default '{}'
                 check (services <@ array['escrow', 'guarantee_letter', 'letter_of_credit', 'open_account']),
  integration    text not null default 'none' check (integration in ('none', 'sandbox', 'live')),
  source_url     text,
  created_at     timestamptz not null default now()
);

alter table public.labs              enable row level security;
alter table public.payment_providers enable row level security;

drop policy if exists labs_read on public.labs;
create policy labs_read on public.labs for select to authenticated using (true);
drop policy if exists labs_admin on public.labs;
create policy labs_admin on public.labs for all to authenticated
  using (public.is_platform_admin()) with check (public.is_platform_admin());

drop policy if exists providers_read on public.payment_providers;
create policy providers_read on public.payment_providers for select to authenticated using (true);
drop policy if exists providers_admin on public.payment_providers;
create policy providers_admin on public.payment_providers for all to authenticated
  using (public.is_platform_admin()) with check (public.is_platform_admin());

revoke all on public.labs, public.payment_providers from anon;
grant select, insert, update, delete on public.labs, public.payment_providers to authenticated;

-- ---------- file storage ---------------------------------------------
-- Private bucket; files live under <company_id>/<file>. 10 MB, PDF or image.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('documents', 'documents', false, 10485760,
        array['application/pdf', 'image/png', 'image/jpeg'])
on conflict (id) do nothing;

drop policy if exists documents_files_insert on storage.objects;
create policy documents_files_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'documents'
              and (storage.foldername(name))[1] = public.my_company_id()::text);

drop policy if exists documents_files_select on storage.objects;
create policy documents_files_select on storage.objects
  for select to authenticated
  using (bucket_id = 'documents'
         and ((storage.foldername(name))[1] = public.my_company_id()::text
              or public.is_platform_admin()));

-- ---------- v2.1: admins see company names in the verification queue --
drop policy if exists companies_admin_select on public.companies;
create policy companies_admin_select on public.companies
  for select to authenticated using (public.is_platform_admin());

-- ---------- v2.2: link a document to a supplier record in the app ----
alter table public.documents add column if not exists supplier_ref text check (char_length(supplier_ref) <= 32);
drop view if exists public.documents_v;
create view public.documents_v
with (security_invoker = true) as
  select d.*,
         case when d.status = 'verified' and d.valid_until is not null and d.valid_until < current_date
              then 'expired' else d.status end as effective_status,
         case when d.valid_until is null then null else d.valid_until - current_date end as days_left
  from public.documents d;
grant select on public.documents_v to authenticated;
