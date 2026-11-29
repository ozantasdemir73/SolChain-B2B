-- =====================================================================
-- SolChain B2B · Supabase schema · part 3: pilot features
-- Run after schema.sql and 02_documents.sql, once, in the SQL Editor.
--
--   doc_requirements   which documents each sector needs (SolChain default
--                      checklist, editable by platform admins; it is a
--                      platform policy, not a legal list)
--   supplier_links     a manufacturer invites a supplier by email; once the
--                      supplier accepts, the manufacturer can see the
--                      supplier's verified documents and compliance
--   company_compliance one row per requirement: ok / missing / pending /
--                      expired / too_old
-- =====================================================================

-- ---------- columns --------------------------------------------------

alter table public.companies add column if not exists sector text;
alter table public.documents add column if not exists requirement_code text check (char_length(requirement_code) <= 64);

drop view if exists public.documents_v;
create view public.documents_v
with (security_invoker = true) as
  select d.*,
         case when d.status = 'verified' and d.valid_until is not null and d.valid_until < current_date
              then 'expired' else d.status end as effective_status,
         case when d.valid_until is null then null else d.valid_until - current_date end as days_left
  from public.documents d;
grant select on public.documents_v to authenticated;

-- ---------- sector document requirements -----------------------------

create table if not exists public.doc_requirements (
  code          text primary key,
  sector        text not null,           -- '*' = every sector
  doc_type      text not null,
  name_tr       text not null,
  name_en       text not null,
  required      boolean not null default true,
  max_age_days  integer,                 -- document must be newer than this (by issue date)
  sort          integer not null default 0
);
alter table public.doc_requirements enable row level security;
drop policy if exists req_read on public.doc_requirements;
create policy req_read on public.doc_requirements for select to authenticated using (true);
drop policy if exists req_admin on public.doc_requirements;
create policy req_admin on public.doc_requirements for all to authenticated
  using (public.is_platform_admin()) with check (public.is_platform_admin());
revoke all on public.doc_requirements from anon;
grant select, insert, update, delete on public.doc_requirements to authenticated;

insert into public.doc_requirements (code, sector, doc_type, name_tr, name_en, required, max_age_days, sort) values
 ('base_activity',  '*', 'activity_certificate', 'Faaliyet belgesi (oda kaydı)', 'Activity certificate (chamber registry)', true, 90, 1),
 ('base_tax',       '*', 'tax_certificate',      'Vergi levhası',                 'Tax certificate',                          true, null, 2),
 ('base_sgk',       '*', 'sgk_no_debt',          'SGK borcu yoktur yazısı',       'SGK no-debt letter',                       true, 30, 3),
 ('metal_iso9001',  'metal', 'iso_certificate', 'ISO 9001', 'ISO 9001', true, null, 10),
 ('metal_en10204',  'metal', 'lab_report', 'EN 10204 3.1 muayene belgesi', 'EN 10204 3.1 inspection certificate', true, null, 11),
 ('metal_iatf',     'metal', 'iso_certificate', 'IATF 16949', 'IATF 16949', false, null, 12),
 ('plastik_iso9001','plastik', 'iso_certificate', 'ISO 9001', 'ISO 9001', true, null, 10),
 ('plastik_tds',    'plastik', 'other', 'Malzeme teknik föyü', 'Material data sheet', true, null, 11),
 ('plastik_reach',  'plastik', 'other', 'REACH uygunluk beyanı', 'REACH declaration of conformity', false, null, 12),
 ('kimya_iso9001',  'kimya', 'iso_certificate', 'ISO 9001', 'ISO 9001', true, null, 10),
 ('kimya_iso14001', 'kimya', 'iso_certificate', 'ISO 14001', 'ISO 14001', true, null, 11),
 ('kimya_tds',      'kimya', 'other', 'Ürün teknik föyü', 'Product data sheet', false, null, 12),
 ('tekstil_iso9001','tekstil', 'iso_certificate', 'ISO 9001', 'ISO 9001', true, null, 10),
 ('tekstil_oeko',   'tekstil', 'other', 'OEKO-TEX Standard 100', 'OEKO-TEX Standard 100', true, null, 11),
 ('tekstil_dye',    'tekstil', 'lab_report', 'Boyahane test raporu', 'Dye-house test report', false, null, 12),
 ('gida_iso22000',  'gida', 'iso_certificate', 'ISO 22000', 'ISO 22000', true, null, 10),
 ('gida_kayit',     'gida', 'other', 'Gıda işletmesi kayıt belgesi', 'Food business registration certificate', true, null, 11),
 ('gida_pestisit',  'gida', 'lab_report', 'Pestisit analiz raporu', 'Pesticide analysis report', false, null, 12),
 ('alu_iso9001',    'aluminyum', 'iso_certificate', 'ISO 9001', 'ISO 9001', true, null, 10),
 ('alu_en10204',    'aluminyum', 'lab_report', 'EN 10204 3.1 muayene belgesi', 'EN 10204 3.1 inspection certificate', true, null, 11),
 ('alu_asi',        'aluminyum', 'other', 'ASI Performans Standardı', 'ASI Performance Standard', false, null, 12),
 ('bakir_iso9001',  'bakir', 'iso_certificate', 'ISO 9001', 'ISO 9001', true, null, 10),
 ('bakir_en1977',   'bakir', 'other', 'EN 1977 uygunluk beyanı', 'EN 1977 declaration of conformity', true, null, 11),
 ('bakir_lme',      'bakir', 'other', 'LME marka kaydı', 'LME brand registration', false, null, 12),
 ('kaucuk_iso9001', 'kaucuk', 'iso_certificate', 'ISO 9001', 'ISO 9001', true, null, 10),
 ('kaucuk_iatf',    'kaucuk', 'iso_certificate', 'IATF 16949', 'IATF 16949', true, null, 11),
 ('kaucuk_reach',   'kaucuk', 'other', 'REACH uygunluk beyanı', 'REACH declaration of conformity', false, null, 12),
 ('pamuk_iso9001',  'pamuk', 'iso_certificate', 'ISO 9001', 'ISO 9001', true, null, 10),
 ('pamuk_oeko',     'pamuk', 'other', 'OEKO-TEX Standard 100', 'OEKO-TEX Standard 100', true, null, 11),
 ('pamuk_bci',      'pamuk', 'other', 'Better Cotton üyelik belgesi', 'Better Cotton membership', false, null, 12),
 ('kagit_iso9001',  'kagit', 'iso_certificate', 'ISO 9001', 'ISO 9001', true, null, 10),
 ('kagit_fsc',      'kagit', 'other', 'FSC tedarik zinciri belgesi', 'FSC chain-of-custody certificate', true, null, 11),
 ('kagit_food',     'kagit', 'other', 'Gıda temasına uygunluk beyanı', 'Food-contact declaration', false, null, 12),
 ('cam_iso9001',    'cam', 'iso_certificate', 'ISO 9001', 'ISO 9001', true, null, 10),
 ('cam_en572',      'cam', 'other', 'EN 572 uygunluk beyanı', 'EN 572 declaration of conformity', true, null, 11),
 ('cam_ce',         'cam', 'other', 'CE işareti', 'CE marking', false, null, 12)
on conflict (code) do nothing;

-- ---------- manufacturer ↔ supplier links -----------------------------

create table if not exists public.supplier_links (
  id                   uuid primary key default gen_random_uuid(),
  buyer_company_id     uuid not null references public.companies(id) on delete cascade,
  supplier_company_id  uuid references public.companies(id) on delete cascade,
  invited_email        text not null check (invited_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  status               text not null default 'invited' check (status in ('invited', 'active', 'ended')),
  created_by           uuid references auth.users(id) default auth.uid(),
  created_at           timestamptz not null default now(),
  accepted_at          timestamptz
);
create unique index if not exists supplier_links_open_idx
  on public.supplier_links (buyer_company_id, lower(invited_email)) where status <> 'ended';
alter table public.supplier_links enable row level security;

create or replace function public.my_email()
returns text language sql stable as $$ select lower(coalesce(auth.jwt() ->> 'email', '')) $$;

drop policy if exists links_select on public.supplier_links;
create policy links_select on public.supplier_links
  for select to authenticated
  using (buyer_company_id = public.my_company_id()
         or supplier_company_id = public.my_company_id()
         or (status = 'invited' and lower(invited_email) = public.my_email())
         or public.is_platform_admin());
revoke all on public.supplier_links from anon;
grant select on public.supplier_links to authenticated;

-- Companies on the other side of an active link (no RLS recursion).
create or replace function public.linked_company_ids()
returns setof uuid
language sql stable security definer
set search_path = public
as $$
  select supplier_company_id from public.supplier_links
   where status = 'active' and buyer_company_id = public.my_company_id()
  union
  select buyer_company_id from public.supplier_links
   where status = 'active' and supplier_company_id = public.my_company_id()
  union
  select buyer_company_id from public.supplier_links
   where status = 'invited' and lower(invited_email) = public.my_email()
$$;
revoke execute on function public.linked_company_ids() from public, anon;
grant  execute on function public.linked_company_ids() to authenticated;

drop policy if exists companies_linked_select on public.companies;
create policy companies_linked_select on public.companies
  for select to authenticated using (id in (select public.linked_company_ids()));

-- A buyer sees the verified documents of its active suppliers (not the files).
drop policy if exists documents_linked_select on public.documents;
create policy documents_linked_select on public.documents
  for select to authenticated
  using (status = 'verified' and company_id in (
           select supplier_company_id from public.supplier_links
            where status = 'active' and buyer_company_id = public.my_company_id()));

create or replace function public.invite_supplier(p_email text)
returns uuid language plpgsql security definer set search_path = public as $$
declare lid uuid;
begin
  if public.my_company_id() is null then raise exception 'set up your company first'; end if;
  if lower(trim(p_email)) = public.my_email() then raise exception 'you cannot invite yourself'; end if;
  insert into public.supplier_links (buyer_company_id, invited_email)
    values (public.my_company_id(), lower(trim(p_email)))
    returning id into lid;
  return lid;
exception when unique_violation then
  raise exception 'this supplier is already invited';
end $$;

create or replace function public.accept_invite(p_link uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if public.my_company_id() is null then raise exception 'set up your company first'; end if;
  update public.supplier_links
     set supplier_company_id = public.my_company_id(), status = 'active', accepted_at = now()
   where id = p_link and status = 'invited' and lower(invited_email) = public.my_email()
     and buyer_company_id <> public.my_company_id();
  if not found then raise exception 'invitation not found'; end if;
end $$;

create or replace function public.end_link(p_link uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.supplier_links set status = 'ended'
   where id = p_link and status <> 'ended'
     and (buyer_company_id = public.my_company_id() or supplier_company_id = public.my_company_id()
          or (status = 'invited' and lower(invited_email) = public.my_email()));
  if not found then raise exception 'link not found'; end if;
end $$;

-- ---------- compliance -----------------------------------------------

create or replace function public.company_compliance(p_company uuid)
returns table (code text, name_tr text, name_en text, required boolean, max_age_days integer,
               state text, valid_until date, issued_on date)
language plpgsql stable security definer
set search_path = public
as $$
#variable_conflict use_column
declare v_sector text;
begin
  if not (p_company = public.my_company_id() or public.is_platform_admin()
          or exists (select 1 from public.supplier_links l
                      where l.status = 'active' and l.buyer_company_id = public.my_company_id()
                        and l.supplier_company_id = p_company)) then
    raise exception 'not allowed';
  end if;
  select c.sector into v_sector from public.companies c where c.id = p_company;
  return query
  select r.code, r.name_tr, r.name_en, r.required, r.max_age_days,
         case
           when d.id is null then case when p.id is not null then 'pending' else 'missing' end
           when d.valid_until is not null and d.valid_until < current_date then 'expired'
           when r.max_age_days is not null and (d.issued_on is null or d.issued_on < current_date - r.max_age_days) then 'too_old'
           else 'ok'
         end,
         d.valid_until, d.issued_on
  from public.doc_requirements r
  left join lateral (
    select x.id, x.valid_until, x.issued_on from public.documents x
     where x.company_id = p_company and x.requirement_code = r.code and x.status = 'verified'
     order by coalesce(x.valid_until, date '9999-12-31') desc, x.created_at desc limit 1) d on true
  left join lateral (
    select x.id from public.documents x
     where x.company_id = p_company and x.requirement_code = r.code and x.status = 'pending' limit 1) p on true
  where r.sector = '*' or r.sector = v_sector
  order by (r.sector = '*') desc, r.required desc, r.sort;
end $$;

revoke execute on function public.invite_supplier(text), public.accept_invite(uuid),
       public.end_link(uuid), public.company_compliance(uuid) from public, anon;
grant  execute on function public.invite_supplier(text), public.accept_invite(uuid),
       public.end_link(uuid), public.company_compliance(uuid), public.my_email() to authenticated;
