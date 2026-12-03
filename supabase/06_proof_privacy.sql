-- =====================================================================
-- SolChain B2B · Supabase schema · part 6: provable records and privacy
-- Run after 05_file_deletion.sql, once, in the SQL Editor. No secrets.
--
--   records   Every order step gets a SHA-256 hash that can be calculated
--             again from the stored row. Each hash also covers the previous
--             one, so a changed or missing step shows. Existing steps are
--             re-hashed once. The Edge Function "anchor-record" writes the
--             hashes to Solana.
--   privacy   SolChain admins no longer see orders or prices. They can open
--             a document file only after the opening has been logged, and
--             the company sees that log.
-- =====================================================================

-- ---------- records --------------------------------------------------

alter table public.trade_events add column if not exists prev_hash text;

-- The exact text that is hashed. The note comes last: it may contain "|".
create or replace function public.trade_event_text(e public.trade_events)
returns text language sql stable set search_path = public as $$
  select concat_ws('|', 'v2', coalesce(e.prev_hash, '-'), e.order_id, e.company_id, e.kind,
    coalesce(e.qty::numeric(14,3)::text, '-'), to_char(e.event_date, 'YYYY-MM-DD'), coalesce(e.actor::text, '-'),
    to_char(e.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US'), coalesce(e.note, ''))
$$;

create or replace function public.trade_log(p_order uuid, p_kind text, p_qty numeric, p_date date, p_note text)
returns void language plpgsql security definer set search_path = public, extensions as $$
declare e public.trade_events;
begin
  select record_hash into e.prev_hash from public.trade_events where order_id = p_order order by id desc limit 1;
  e.order_id := p_order; e.company_id := public.my_company_id(); e.kind := p_kind; e.qty := p_qty;
  e.event_date := coalesce(p_date, current_date); e.note := p_note; e.actor := auth.uid(); e.created_at := clock_timestamp();
  insert into public.trade_events (order_id, company_id, kind, qty, event_date, note, actor, created_at, prev_hash, record_hash)
  values (e.order_id, e.company_id, e.kind, e.qty, e.event_date, e.note, e.actor, e.created_at, e.prev_hash,
          public.trade_hash(public.trade_event_text(e)));
end $$;
revoke execute on function public.trade_log(uuid, text, numeric, date, text) from public, anon, authenticated;

-- Give existing steps the new hash (only those not yet on Solana).
do $$
declare e public.trade_events; last_order uuid; last_hash text;
begin
  for e in select * from public.trade_events order by order_id, id loop
    if last_order is distinct from e.order_id then last_hash := null; end if;
    if e.tx_signature is null then
      e.prev_hash := last_hash;
      e.record_hash := public.trade_hash(public.trade_event_text(e));
      update public.trade_events set prev_hash = e.prev_hash, record_hash = e.record_hash where id = e.id;
    end if;
    last_order := e.order_id; last_hash := e.record_hash;
  end loop;
end $$;

-- Either side of an order can check that its history is unchanged.
create or replace function public.trade_check(p_order uuid)
returns table (id bigint, ok boolean)
language plpgsql stable security definer set search_path = public, extensions as $$
#variable_conflict use_column
begin
  if not exists (select 1 from public.trade_orders o where o.id = p_order
                  and public.my_company_id() in (o.buyer_company_id, o.supplier_company_id)) then
    raise exception 'not your order';
  end if;
  return query
  select e.id, e.record_hash = public.trade_hash(public.trade_event_text(e))
               and e.prev_hash is not distinct from lag(e.record_hash) over (order by e.id)
    from public.trade_events e where e.order_id = p_order order by e.id;
end $$;
revoke execute on function public.trade_check(uuid) from public, anon;
grant  execute on function public.trade_check(uuid) to authenticated;

-- The Edge Function may read hashes and store the Solana signature.
grant usage on schema public to service_role;
grant select on public.trade_events to service_role;
grant update (tx_signature, network) on public.trade_events to service_role;

-- ---------- privacy: orders and prices --------------------------------

drop policy if exists trade_orders_select on public.trade_orders;
create policy trade_orders_select on public.trade_orders for select to authenticated
  using (public.my_company_id() in (buyer_company_id, supplier_company_id));

drop policy if exists trade_events_select on public.trade_events;
create policy trade_events_select on public.trade_events for select to authenticated
  using (exists (select 1 from public.trade_orders o where o.id = order_id
                  and public.my_company_id() in (o.buyer_company_id, o.supplier_company_id)));

-- ---------- privacy: who opened a document ----------------------------

create table if not exists public.document_access_log (
  id           bigint generated always as identity primary key,
  document_id  uuid not null references public.documents(id) on delete cascade,
  actor        uuid not null references auth.users(id),
  action       text not null check (action in ('open', 'check', 'delete')),
  created_at   timestamptz not null default now()
);
create index if not exists document_access_log_doc_idx on public.document_access_log(document_id);
alter table public.document_access_log enable row level security;
drop policy if exists access_log_select on public.document_access_log;
create policy access_log_select on public.document_access_log for select to authenticated
  using (exists (select 1 from public.documents d where d.id = document_id and d.company_id = public.my_company_id())
         or public.is_platform_admin());
revoke all on public.document_access_log from anon, authenticated;
grant select on public.document_access_log to authenticated;

create or replace function public.log_document_access(p_id uuid, p_action text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_platform_admin() then raise exception 'only platform admins'; end if;
  insert into public.document_access_log (document_id, actor, action) values (p_id, auth.uid(), p_action);
end $$;
revoke execute on function public.log_document_access(uuid, text) from public, anon;
grant  execute on function public.log_document_access(uuid, text) to authenticated;

-- True for ten minutes after the signed-in admin logged an access to this file.
create or replace function public.may_open_document(p_path text)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_platform_admin() and exists (
    select 1 from public.document_access_log l join public.documents d on d.id = l.document_id
     where d.file_path = p_path and l.actor = auth.uid() and l.created_at > now() - interval '10 minutes')
$$;
revoke execute on function public.may_open_document(text) from public, anon;
grant  execute on function public.may_open_document(text) to authenticated;

drop policy if exists documents_files_select on storage.objects;
create policy documents_files_select on storage.objects for select to authenticated
  using (bucket_id = 'documents'
         and ((storage.foldername(name))[1] = public.my_company_id()::text or public.may_open_document(name)));
