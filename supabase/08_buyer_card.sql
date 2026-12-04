-- =====================================================================
-- SolChain B2B · Supabase schema · part 8: the manufacturer's scorecard
-- Run after 07_team_notifications.sql, once, in the SQL Editor. No secrets.
--
--   Orders get a payment term in days, counted from the goods receipt.
--   The supplier records the day the money arrived ("paid"). The buyer can
--   object ("pay_disputed"); the supplier can then record it again. Both
--   steps join the same hash chain as every other step.
--   buyer_scorecard() shows suppliers whether the company documents are
--   verified and whether the buyer pays on time. An overdue order without a
--   payment record counts as late. Orders under objection are left out and
--   counted separately. Fewer than 3 payments → "not enough data".
-- =====================================================================

alter table public.trade_orders add column if not exists payment_days integer check (payment_days between 0 and 365);

alter table public.trade_events drop constraint if exists trade_events_kind_check;
alter table public.trade_events add constraint trade_events_kind_check
  check (kind in ('created', 'confirmed', 'rejected', 'shipped', 'received', 'accepted', 'disputed', 'cancelled',
                  'paid', 'pay_disputed'));

create or replace function public.role_may(p_role text, p_kind text)
returns boolean language sql immutable as $$
  select p_role = 'admin' or case
    when p_kind in ('created', 'cancelled', 'confirmed', 'rejected', 'paid', 'pay_disputed') then p_role = 'purchasing_manager'
    when p_kind in ('shipped', 'received') then p_role in ('purchasing_manager', 'warehouse')
    when p_kind in ('accepted', 'disputed') then p_role = 'quality'
    else false end
$$;

-- ---------- create an order: now with a payment term --------------------

drop function if exists public.create_trade_order(uuid, text, text, numeric, text, numeric, date, text);
create or replace function public.create_trade_order(
  p_supplier uuid, p_order_no text, p_material text, p_qty numeric, p_unit text,
  p_price numeric, p_due date, p_note text default null, p_pay_days integer default null)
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
                                   unit, unit_price, due_date, note, payment_days, terms_hash)
  values (me, p_supplier, p_order_no, p_material, p_qty, coalesce(nullif(p_unit, ''), 'ton'), p_price, p_due, p_note, p_pay_days,
          public.trade_hash(concat_ws('|', me, p_supplier, p_order_no, p_material, p_qty, p_unit, p_price, p_due, p_note, p_pay_days)))
  returning id into oid;
  perform public.trade_log(oid, 'created', p_qty, current_date, p_note);
  return oid;
exception when unique_violation then
  raise exception 'order number % already exists', p_order_no;
end $$;

-- ---------- move an order forward: now with payment steps ---------------

create or replace function public.trade_step(
  p_order uuid, p_kind text, p_qty numeric default null, p_date date default null, p_note text default null)
returns void language plpgsql security definer
set search_path = public, extensions
as $$
declare o public.trade_orders; me uuid := public.my_company_id(); nxt text; pay text; recv date;
begin
  select * into o from public.trade_orders where id = p_order for update;
  if not found then raise exception 'order not found'; end if;
  if me is null or (me <> o.buyer_company_id and me <> o.supplier_company_id) then
    raise exception 'not your order';
  end if;
  if p_date is not null and p_date > current_date then raise exception 'date cannot be in the future'; end if;

  if p_kind in ('paid', 'pay_disputed') then
    select e.event_date into recv from public.trade_events e where e.order_id = p_order and e.kind = 'received' order by e.id limit 1;
    select e.kind into pay from public.trade_events e where e.order_id = p_order and e.kind in ('paid', 'pay_disputed') order by e.id desc limit 1;
  end if;

  if me = o.supplier_company_id and p_kind in ('confirmed', 'rejected') and o.status = 'sent' then nxt := p_kind;
  elsif me = o.supplier_company_id and p_kind = 'shipped' and o.status = 'confirmed' then nxt := 'shipped';
  elsif me = o.buyer_company_id and p_kind = 'received' and o.status = 'shipped' then
    if p_qty is null or p_qty < 0 then raise exception 'received quantity is required'; end if;
    nxt := 'received';
  elsif me = o.buyer_company_id and p_kind in ('accepted', 'disputed') and o.status = 'received' then nxt := p_kind;
  elsif me = o.buyer_company_id and p_kind = 'cancelled' and o.status in ('sent', 'confirmed') then nxt := 'cancelled';
  -- payment steps leave the order status as it is
  elsif me = o.supplier_company_id and p_kind = 'paid' and o.payment_days is not null
        and recv is not null and pay is distinct from 'paid' then nxt := o.status;
  elsif me = o.buyer_company_id and p_kind = 'pay_disputed' and o.payment_days is not null
        and (pay = 'paid' or (pay is null and current_date > recv + o.payment_days)) then nxt := o.status;
  else
    raise exception 'step "%" is not allowed now (order is %)', p_kind, o.status;
  end if;

  update public.trade_orders set status = nxt, updated_at = now() where id = p_order;
  perform public.trade_log(p_order, p_kind, p_qty, p_date, p_note);
end $$;

-- ---------- what suppliers see about a manufacturer ---------------------

create or replace function public.buyer_scorecard(p_buyer uuid)
returns table (docs_required integer, docs_ok integer, payments integer, on_time integer, on_time_pct numeric,
               avg_late_days numeric, overdue integer, pay_disputed integer,
               quality_decided integer, quality_disputed integer, enough_data boolean)
language plpgsql stable security definer
set search_path = public
as $$
#variable_conflict use_column
begin
  -- the company itself, its suppliers, and suppliers it has invited
  if not (p_buyer = public.my_company_id()
          or exists (select 1 from public.supplier_links l where l.buyer_company_id = p_buyer
                      and ((l.status = 'active' and l.supplier_company_id = public.my_company_id())
                           or (l.status = 'invited' and lower(l.invited_email) = public.my_email())))) then
    raise exception 'not allowed';
  end if;
  return query
  with r as (   -- the company documents every firm needs
    select exists (select 1 from public.documents d
                    where d.company_id = p_buyer and d.requirement_code = q.code and d.status = 'verified'
                      and (d.valid_until is null or d.valid_until >= current_date)
                      and (q.max_age_days is null or d.issued_on >= current_date - q.max_age_days)) as ok
      from public.doc_requirements q where q.sector = '*' and q.required
  ), o as (
    select t.status, t.payment_days,
           (select e.event_date from public.trade_events e where e.order_id = t.id and e.kind = 'received' order by e.id limit 1) as recv,
           p.kind as pay, p.event_date as pay_date
      from public.trade_orders t
      left join lateral (select e.kind, e.event_date from public.trade_events e
                          where e.order_id = t.id and e.kind in ('paid', 'pay_disputed') order by e.id desc limit 1) p on true
     where t.buyer_company_id = p_buyer
  ), l as (     -- days late, only for payments that are recorded or overdue
    select pay, case
             when pay = 'paid' then greatest(pay_date - (recv + payment_days), 0)
             when pay is null and status <> 'disputed' and current_date > recv + payment_days then current_date - (recv + payment_days)
           end as late
      from o where recv is not null and payment_days is not null
  )
  select (select count(*) from r)::int, (select count(*) from r where ok)::int,
         count(late)::int, (count(*) filter (where late = 0))::int,
         case when count(late) > 0 then round(100.0 * count(*) filter (where late = 0) / count(late), 1) end,
         round(avg(late), 1),
         (count(*) filter (where late > 0 and pay is null))::int,
         (count(*) filter (where pay = 'pay_disputed'))::int,
         (select count(*) from o where status in ('accepted', 'disputed'))::int,
         (select count(*) from o where status = 'disputed')::int,
         count(late) >= 3
    from l;
end $$;

revoke execute on function public.create_trade_order(uuid, text, text, numeric, text, numeric, date, text, integer),
       public.buyer_scorecard(uuid) from public, anon;
grant  execute on function public.create_trade_order(uuid, text, text, numeric, text, numeric, date, text, integer),
       public.buyer_scorecard(uuid) to authenticated;
