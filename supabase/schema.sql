-- =====================================================================
-- SolChain B2B · Supabase (PostgreSQL) schema · v1
-- Run once in Supabase → SQL Editor. Safe to read: contains no secrets.
--
-- Design
--   companies      a manufacturer or supplier account
--   profiles       one row per signed-in user, linked to a company and a role
--   orders         purchase orders of a company (business data stays off-chain)
--   order_steps    append-only log of each procurement step, with the
--                  SHA-256 hash and the Solana transaction signature
--
-- Security
--   Row Level Security on every table: a user only ever sees rows of
--   their own company. order_steps cannot be updated or deleted, so the
--   off-chain log matches the on-chain proofs.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------- tables ----------------------------------------------------

create table if not exists public.companies (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(name) between 2 and 120),
  kind        text not null default 'manufacturer'
              check (kind in ('manufacturer', 'supplier')),
  tax_id      text,
  city        text,
  country     text not null default 'TR',
  created_at  timestamptz not null default now()
);

create table if not exists public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  company_id  uuid not null references public.companies(id) on delete cascade,
  full_name   text not null check (char_length(full_name) between 2 and 80),
  role        text not null default 'admin'
              check (role in ('requester', 'department_manager', 'purchasing_specialist',
                              'purchasing_manager', 'finance_director', 'quality',
                              'warehouse', 'admin')),
  created_at  timestamptz not null default now()
);

create table if not exists public.orders (
  id                 uuid primary key default gen_random_uuid(),
  company_id         uuid not null references public.companies(id) on delete cascade,
  order_no           text not null check (char_length(order_no) between 1 and 32),
  supplier_name      text not null,
  category           text not null,
  material           text,
  quantity           numeric(14,3) not null check (quantity > 0),
  unit               text not null default 'ton',
  unit_price         numeric(16,2) not null check (unit_price >= 0),
  currency           text not null default 'TRY',
  payment_term_days  integer not null default 0 check (payment_term_days between 0 and 365),
  guarantee          text not null check (guarantee in ('kosullu', 'teminat', 'akreditif', 'acik')),
  incoterm           text,
  stage              smallint not null default 0 check (stage between 0 and 7),
  terms_hash         text check (terms_hash ~ '^[0-9a-f]{64}$'),
  created_by         uuid references auth.users(id) default auth.uid(),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  unique (company_id, order_no)
);

create table if not exists public.order_steps (
  id            bigint generated always as identity primary key,
  order_id      uuid not null references public.orders(id) on delete cascade,
  company_id    uuid not null references public.companies(id) on delete cascade,
  step          text not null check (char_length(step) between 1 and 48),
  note          text,
  signer        text,
  record_hash   text check (record_hash ~ '^[0-9a-f]{64}$'),
  tx_signature  text,
  network       text not null default 'simulation'
                check (network in ('simulation', 'devnet', 'mainnet')),
  created_by    uuid references auth.users(id) default auth.uid(),
  created_at    timestamptz not null default now()
);

create index if not exists order_steps_order_idx on public.order_steps(order_id);
create index if not exists orders_company_idx    on public.orders(company_id);
create index if not exists profiles_company_idx  on public.profiles(company_id);

-- ---------- helper functions -----------------------------------------

-- The company of the signed-in user (used by the RLS policies).
create or replace function public.my_company_id()
returns uuid
language sql stable security definer
set search_path = public
as $$
  select company_id from public.profiles where id = auth.uid()
$$;

-- First sign-in: create the user's company and profile in one step.
create or replace function public.create_company_and_profile(
  p_company   text,
  p_kind      text default 'manufacturer',
  p_full_name text default null,
  p_role      text default 'admin'
)
returns uuid
language plpgsql security definer
set search_path = public
as $$
declare
  cid uuid;
begin
  if auth.uid() is null then
    raise exception 'not signed in';
  end if;
  if exists (select 1 from public.profiles where id = auth.uid()) then
    raise exception 'profile already exists';
  end if;
  insert into public.companies (name, kind)
    values (p_company, coalesce(p_kind, 'manufacturer'))
    returning id into cid;
  insert into public.profiles (id, company_id, full_name, role)
    values (auth.uid(), cid,
            coalesce(nullif(p_full_name, ''), split_part(auth.email(), '@', 1)),
            coalesce(p_role, 'admin'));
  return cid;
end
$$;

create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end
$$;

drop trigger if exists orders_touch on public.orders;
create trigger orders_touch before update on public.orders
  for each row execute function public.touch_updated_at();

-- ---------- row level security ---------------------------------------

alter table public.companies   enable row level security;
alter table public.profiles    enable row level security;
alter table public.orders      enable row level security;
alter table public.order_steps enable row level security;

drop policy if exists companies_select on public.companies;
create policy companies_select on public.companies
  for select to authenticated using (id = public.my_company_id());

drop policy if exists companies_update on public.companies;
create policy companies_update on public.companies
  for update to authenticated
  using (id = public.my_company_id())
  with check (id = public.my_company_id());

drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles
  for select to authenticated using (company_id = public.my_company_id());

drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles
  for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid() and company_id = public.my_company_id());

drop policy if exists orders_select on public.orders;
create policy orders_select on public.orders
  for select to authenticated using (company_id = public.my_company_id());

drop policy if exists orders_insert on public.orders;
create policy orders_insert on public.orders
  for insert to authenticated with check (company_id = public.my_company_id());

drop policy if exists orders_update on public.orders;
create policy orders_update on public.orders
  for update to authenticated
  using (company_id = public.my_company_id())
  with check (company_id = public.my_company_id());

drop policy if exists order_steps_select on public.order_steps;
create policy order_steps_select on public.order_steps
  for select to authenticated using (company_id = public.my_company_id());

-- Steps are append-only: insert allowed, no update or delete policy.
drop policy if exists order_steps_insert on public.order_steps;
create policy order_steps_insert on public.order_steps
  for insert to authenticated
  with check (
    company_id = public.my_company_id()
    and exists (select 1 from public.orders o
                where o.id = order_id and o.company_id = public.my_company_id())
  );

-- ---------- privileges (API access is granted explicitly) ------------

grant usage on schema public to anon, authenticated;

revoke all on public.companies, public.profiles, public.orders, public.order_steps from anon;
grant select, update          on public.companies   to authenticated;
grant select, update          on public.profiles    to authenticated;
grant select, insert, update  on public.orders      to authenticated;
grant select, insert          on public.order_steps to authenticated;
grant usage, select on all sequences in schema public to authenticated;

revoke execute on function public.create_company_and_profile(text, text, text, text) from public, anon;
grant  execute on function public.create_company_and_profile(text, text, text, text) to authenticated;
revoke execute on function public.my_company_id() from public, anon;
grant  execute on function public.my_company_id() to authenticated;

-- ---------- v1.1: app state snapshot ---------------------------------
-- The web app keeps its full order object (stage, funds, lot, invoice...)
-- in this column so an order can be restored exactly after a reload.
alter table public.orders add column if not exists data jsonb;
