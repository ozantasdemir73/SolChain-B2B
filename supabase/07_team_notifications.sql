-- =====================================================================
-- SolChain B2B · Supabase schema · part 7: employees, roles, notifications
-- Run after 06_proof_privacy.sql, once, in the SQL Editor. No secrets.
--
-- Roles used by the app
--   admin               everything, including employees and company details
--   purchasing_manager  orders and supplier invitations
--   warehouse           shipping and goods receipt
--   quality             quality decision
-- =====================================================================

create or replace function public.my_role()
returns text language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid()
$$;
revoke execute on function public.my_role() from public, anon;
grant  execute on function public.my_role() to authenticated;

-- Nobody can give themselves another role; only admins edit the company.
revoke update on public.profiles from authenticated;
grant  update (full_name) on public.profiles to authenticated;
revoke update on public.companies from authenticated;
grant  update (name, tax_id, city, sector) on public.companies to authenticated;
drop policy if exists companies_update on public.companies;
create policy companies_update on public.companies for update to authenticated
  using (id = public.my_company_id() and public.my_role() = 'admin')
  with check (id = public.my_company_id());

-- The person who creates a company is always its admin (p_role is ignored).
create or replace function public.create_company_and_profile(
  p_company text, p_kind text default 'manufacturer', p_full_name text default null, p_role text default 'admin')
returns uuid language plpgsql security definer set search_path = public as $$
declare cid uuid;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if exists (select 1 from public.profiles where id = auth.uid()) then raise exception 'profile already exists'; end if;
  insert into public.companies (name, kind) values (p_company, coalesce(p_kind, 'manufacturer')) returning id into cid;
  insert into public.profiles (id, company_id, full_name, role)
    values (auth.uid(), cid, coalesce(nullif(p_full_name, ''), split_part(auth.email(), '@', 1)), 'admin');
  return cid;
end $$;

-- ---------- employees --------------------------------------------------

create table if not exists public.member_invites (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references public.companies(id) on delete cascade,
  email       text not null check (email = lower(email) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  role        text not null check (role in ('admin', 'purchasing_manager', 'warehouse', 'quality')),
  created_at  timestamptz not null default now(),
  unique (company_id, email)
);
alter table public.member_invites enable row level security;
drop policy if exists member_invites_select on public.member_invites;
create policy member_invites_select on public.member_invites for select to authenticated
  using (company_id = public.my_company_id() and public.my_role() = 'admin');
revoke all on public.member_invites from anon, authenticated;
grant select on public.member_invites to authenticated;

create or replace function public.invite_member(p_email text, p_role text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if public.my_role() is distinct from 'admin' then raise exception 'only company admins can add employees'; end if;
  if lower(trim(p_email)) = public.my_email() then raise exception 'you cannot invite yourself'; end if;
  insert into public.member_invites (company_id, email, role)
    values (public.my_company_id(), lower(trim(p_email)), p_role)
    on conflict (company_id, email) do update set role = excluded.role, created_at = now();
end $$;

-- The newest open invitation of the signed-in person.
create or replace function public.pending_member_invite()
returns table (company text, role text) language sql stable security definer set search_path = public as $$
  select c.name, i.role from public.member_invites i join public.companies c on c.id = i.company_id
   where i.email = public.my_email() and public.my_email() <> '' order by i.created_at desc limit 1
$$;

create or replace function public.accept_member_invite(p_name text)
returns void language plpgsql security definer set search_path = public as $$
declare i public.member_invites;
begin
  if auth.uid() is null or public.my_email() = '' then raise exception 'not signed in'; end if;
  if exists (select 1 from public.profiles where id = auth.uid()) then raise exception 'you already belong to a company'; end if;
  select * into i from public.member_invites where email = public.my_email() order by created_at desc limit 1;
  if not found then raise exception 'invitation not found'; end if;
  insert into public.profiles (id, company_id, full_name, role) values (auth.uid(), i.company_id, trim(p_name), i.role);
  delete from public.member_invites where id = i.id;
end $$;

-- Changes an employee's role; p_role null removes the employee.
create or replace function public.set_member(p_user uuid, p_role text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if public.my_role() is distinct from 'admin' then raise exception 'only company admins can change employees'; end if;
  if p_user = auth.uid() then raise exception 'you cannot change yourself'; end if;
  if p_role is null then
    delete from public.profiles where id = p_user and company_id = public.my_company_id();
  else
    if p_role not in ('admin', 'purchasing_manager', 'warehouse', 'quality') then raise exception 'unknown role'; end if;
    update public.profiles set role = p_role where id = p_user and company_id = public.my_company_id();
  end if;
  if not found then raise exception 'employee not found'; end if;
end $$;

create or replace function public.cancel_member_invite(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if public.my_role() is distinct from 'admin' then raise exception 'only company admins can change employees'; end if;
  delete from public.member_invites where id = p_id and company_id = public.my_company_id();
end $$;

revoke execute on function public.invite_member(text, text), public.pending_member_invite(), public.accept_member_invite(text),
       public.set_member(uuid, text), public.cancel_member_invite(uuid) from public, anon;
grant  execute on function public.invite_member(text, text), public.pending_member_invite(), public.accept_member_invite(text),
       public.set_member(uuid, text), public.cancel_member_invite(uuid) to authenticated;

-- ---------- who may do which order step ---------------------------------

create or replace function public.role_may(p_role text, p_kind text)
returns boolean language sql immutable as $$
  select p_role = 'admin' or case
    when p_kind in ('created', 'cancelled', 'confirmed', 'rejected') then p_role = 'purchasing_manager'
    when p_kind in ('shipped', 'received') then p_role in ('purchasing_manager', 'warehouse')
    when p_kind in ('accepted', 'disputed') then p_role = 'quality'
    else false end
$$;

create or replace function public.check_event_role()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not coalesce(public.role_may(public.my_role(), new.kind), false) then
    raise exception 'your role is not allowed to do this step';
  end if;
  return new;
end $$;
drop trigger if exists trade_events_role on public.trade_events;
create trigger trade_events_role before insert on public.trade_events
  for each row execute function public.check_event_role();

create or replace function public.check_link_role()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if coalesce(public.my_role(), '') not in ('admin', 'purchasing_manager') then
    raise exception 'your role is not allowed to manage suppliers';
  end if;
  return new;
end $$;
drop trigger if exists supplier_links_role on public.supplier_links;
create trigger supplier_links_role before insert or update on public.supplier_links
  for each row execute function public.check_link_role();

-- ---------- notification emails ----------------------------------------
-- The Edge Function "notify" emails the other side once per step.

do $$ begin
  if not exists (select 1 from information_schema.columns
                  where table_schema = 'public' and table_name = 'trade_events' and column_name = 'notified_at') then
    alter table public.trade_events add column notified_at timestamptz;
    update public.trade_events set notified_at = now();   -- no emails about old steps
  end if;
end $$;
grant select on public.trade_orders, public.companies, public.profiles to service_role;
grant update (notified_at) on public.trade_events to service_role;
