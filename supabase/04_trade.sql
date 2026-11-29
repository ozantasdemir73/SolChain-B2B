-- =====================================================================
-- SolChain B2B · Supabase schema · part 4: real orders and scorecard
-- Run after 03_pilot.sql, once, in the SQL Editor. Contains no secrets.
--
--   trade_orders       a real order between a manufacturer and a connected
--                      supplier (both are SolChain companies)
--   trade_events       append-only log of every step, each with a SHA-256
--                      record hash computed by the database
--   trade_step()       the only way to move an order forward; it checks
--                      who may do what:
--                        supplier: confirm / reject, then ship
--                        buyer:    receive (date + quantity), then accept
--                                  or dispute; cancel before shipping
--   supplier_scorecard computed only from real events: on-time-in-full,
--                      quality acceptance, confirmation speed, documents.
--                      Fewer than 3 deliveries → "not enough data".
-- =====================================================================

create table if not exists public.trade_orders (
  id                   uuid primary key default gen_random_uuid(),
  buyer_company_id     uuid not null references public.companies(id) on delete cascade,
  supplier_company_id  uuid not null references public.companies(id) on delete cascade,
  order_no             text not null check (char_length(order_no) between 1 and 32),
  material             text not null check (char_length(material) between 2 and 160),
  quantity             numeric(14,3) not null check (quantity > 0),
  unit                 text not null default 'ton' check (char_length(unit) between 1 and 16),
  unit_price           numeric(16,2) not null check (unit_price >= 0),
  currency             text not null default 'TRY',
  due_date             date not null,
  note                 text,
  status               text not null default 'sent'
                       check (status in ('sent', 'confirmed', 'rejected', 'shipped', 'received',
                                         'accepted', 'disputed', 'cancelled')),
  terms_hash           text,
  created_by           uuid references auth.users(id) default auth.uid(),
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  unique (buyer_company_id, order_no),
  check (buyer_company_id <> supplier_company_id)
);

create table if not exists public.trade_events (
  id            bigint generated always as identity primary key,
  order_id      uuid not null references public.trade_orders(id) on delete cascade,
  company_id    uuid not null references public.companies(id) on delete cascade,  -- who acted
  kind          text not null check (kind in ('created', 'confirmed', 'rejected', 'shipped', 'received',
                                              'accepted', 'disputed', 'cancelled')),
  qty           numeric(14,3),
  event_date    date not null default current_date,
  note          text,
  record_hash   text not null,
  tx_signature  text,
  network       text not null default 'simulation' check (network in ('simulation', 'devnet', 'mainnet')),
  actor         uuid references auth.users(id) default auth.uid(),
  created_at    timestamptz not null default now()
);
create index if not exists trade_orders_buyer_idx    on public.trade_orders(buyer_company_id);
create index if not exists trade_orders_supplier_idx on public.trade_orders(supplier_company_id);
create index if not exists trade_events_order_idx    on public.trade_events(order_id);

alter table public.trade_orders enable row level security;
alter table public.trade_events enable row level security;

drop policy if exists trade_orders_select on public.trade_orders;
create policy trade_orders_select on public.trade_orders for select to authenticated
  using (buyer_company_id = public.my_company_id() or supplier_company_id = public.my_company_id()
         or public.is_platform_admin());

drop policy if exists trade_events_select on public.trade_events;
create policy trade_events_select on public.trade_events for select to authenticated
  using (exists (select 1 from public.trade_orders o where o.id = order_id
                  and (o.buyer_company_id = public.my_company_id()
                       or o.supplier_company_id = public.my_company_id()))
         or public.is_platform_admin());

revoke all on public.trade_orders, public.trade_events from anon;
grant select on public.trade_orders, public.trade_events to authenticated;
-- No direct insert/update: every change goes through the functions below.

-- ---------- helpers ----------------------------------------------------

create or replace function public.trade_hash(p text)
returns text language sql immutable
set search_path = public, extensions
as $$ select encode(digest(p, 'sha256'), 'hex') $$;

create or replace function public.trade_log(p_order uuid, p_kind text, p_qty numeric, p_date date, p_note text)
returns void language plpgsql security definer
set search_path = public, extensions
as $$
begin
  insert into public.trade_events (order_id, company_id, kind, qty, event_date, note, record_hash)
  values (p_order, public.my_company_id(), p_kind, p_qty, coalesce(p_date, current_date), p_note,
          public.trade_hash(concat_ws('|', p_order, p_kind, p_qty, coalesce(p_date, current_date),
                                      p_note, auth.uid(), clock_timestamp())));
end $$;
revoke execute on function public.trade_log(uuid, text, numeric, date, text) from public, anon, authenticated;

-- ---------- create an order -------------------------------------------

create or replace function public.create_trade_order(
  p_supplier uuid, p_order_no text, p_material text, p_qty numeric, p_unit text,
  p_price numeric, p_due date, p_note text default null)
returns uuid language plpgsql security definer
set search_path = public, extensions
as $$
declare oid uuid; me uuid := public.my_company_id();
begin
  if me is null then raise exception 'set up your company first'; end if;
  if not exists (select 1 from public.supplier_links l where l.status = 'active'
                  and l.buyer_company_id = me and l.supplier_company_id = p_supplier) then
    raise exception 'this supplier is not connected to your company';
  end if;
  if p_due < current_date then raise exception 'delivery date cannot be in the past'; end if;
  insert into public.trade_orders (buyer_company_id, supplier_company_id, order_no, material, quantity,
                                   unit, unit_price, due_date, note, terms_hash)
  values (me, p_supplier, p_order_no, p_material, p_qty, coalesce(nullif(p_unit, ''), 'ton'), p_price, p_due, p_note,
          public.trade_hash(concat_ws('|', me, p_supplier, p_order_no, p_material, p_qty, p_unit, p_price, p_due, p_note)))
  returning id into oid;
  perform public.trade_log(oid, 'created', p_qty, current_date, p_note);
  return oid;
exception when unique_violation then
  raise exception 'order number % already exists', p_order_no;
end $$;

-- ---------- move an order forward --------------------------------------

create or replace function public.trade_step(
  p_order uuid, p_kind text, p_qty numeric default null, p_date date default null, p_note text default null)
returns void language plpgsql security definer
set search_path = public, extensions
as $$
declare o public.trade_orders; me uuid := public.my_company_id(); nxt text;
begin
  select * into o from public.trade_orders where id = p_order for update;
  if not found then raise exception 'order not found'; end if;
  if me is null or (me <> o.buyer_company_id and me <> o.supplier_company_id) then
    raise exception 'not your order';
  end if;
  if p_date is not null and p_date > current_date then raise exception 'date cannot be in the future'; end if;

  if me = o.supplier_company_id and p_kind in ('confirmed', 'rejected') and o.status = 'sent' then nxt := p_kind;
  elsif me = o.supplier_company_id and p_kind = 'shipped' and o.status = 'confirmed' then nxt := 'shipped';
  elsif me = o.buyer_company_id and p_kind = 'received' and o.status = 'shipped' then
    if p_qty is null or p_qty < 0 then raise exception 'received quantity is required'; end if;
    nxt := 'received';
  elsif me = o.buyer_company_id and p_kind in ('accepted', 'disputed') and o.status = 'received' then nxt := p_kind;
  elsif me = o.buyer_company_id and p_kind = 'cancelled' and o.status in ('sent', 'confirmed') then nxt := 'cancelled';
  else
    raise exception 'step "%" is not allowed now (order is %)', p_kind, o.status;
  end if;

  update public.trade_orders set status = nxt, updated_at = now() where id = p_order;
  perform public.trade_log(p_order, p_kind, p_qty, p_date, p_note);
end $$;

-- ---------- scorecard (real data only) ----------------------------------

create or replace function public.supplier_scorecard(p_supplier uuid)
returns table (orders_total integer, deliveries integer, on_time integer, in_full integer, otif_pct numeric,
               quality_decided integer, quality_ok integer, quality_pct numeric,
               confirm_hours numeric, docs_required integer, docs_ok integer, enough_data boolean)
language plpgsql stable security definer
set search_path = public
as $$
#variable_conflict use_column
begin
  if not (p_supplier = public.my_company_id() or public.is_platform_admin()
          or exists (select 1 from public.supplier_links l where l.status = 'active'
                      and l.buyer_company_id = public.my_company_id() and l.supplier_company_id = p_supplier)) then
    raise exception 'not allowed';
  end if;
  return query
  with o as (
    select t.*,
           (select e.event_date from public.trade_events e where e.order_id = t.id and e.kind = 'received' order by e.id limit 1) as recv_date,
           (select e.qty        from public.trade_events e where e.order_id = t.id and e.kind = 'received' order by e.id limit 1) as recv_qty,
           (select e.created_at from public.trade_events e where e.order_id = t.id and e.kind in ('confirmed', 'rejected') order by e.id limit 1) as conf_at
    from public.trade_orders t where t.supplier_company_id = p_supplier and t.status <> 'cancelled'
  ), d as (select * from o where recv_date is not null),
  c as (select * from public.company_compliance(p_supplier))
  select
    (select count(*) from o)::int,
    (select count(*) from d)::int,
    (select count(*) from d where recv_date <= due_date)::int,
    (select count(*) from d where recv_qty >= quantity * 0.98)::int,
    (select case when count(*) = 0 then null
                 else round(100.0 * count(*) filter (where recv_date <= due_date and recv_qty >= quantity * 0.98) / count(*), 1) end from d),
    (select count(*) from o where status in ('accepted', 'disputed'))::int,
    (select count(*) from o where status = 'accepted')::int,
    (select case when count(*) filter (where status in ('accepted', 'disputed')) = 0 then null
                 else round(100.0 * count(*) filter (where status = 'accepted')
                            / count(*) filter (where status in ('accepted', 'disputed')), 1) end from o),
    (select round(avg(extract(epoch from (conf_at - created_at)) / 3600)::numeric, 1) from o where conf_at is not null),
    (select count(*) from c where c.required)::int,
    (select count(*) from c where c.required and c.state = 'ok')::int,
    (select count(*) >= 3 from d);
end $$;

revoke execute on function public.create_trade_order(uuid, text, text, numeric, text, numeric, date, text),
       public.trade_step(uuid, text, numeric, date, text), public.supplier_scorecard(uuid) from public, anon;
grant  execute on function public.create_trade_order(uuid, text, text, numeric, text, numeric, date, text),
       public.trade_step(uuid, text, numeric, date, text), public.supplier_scorecard(uuid) to authenticated;
