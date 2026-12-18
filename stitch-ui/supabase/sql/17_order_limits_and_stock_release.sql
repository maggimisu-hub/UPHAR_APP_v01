-- ─────────────────────────────────────────────────────────────────────────────
-- Migration 17: Order limits, stock release on cancel, unpaid-order expiry
--
-- Apply after 01–16 in the Supabase SQL editor (requires the owner's approval
-- for production).
--
-- Business rules (decided by the owner on 2026-12-18):
--   1. Per-product limit: products.max_per_order (set by admin). NULL = no
--      limit beyond available stock. Counted per product across its variants.
--   2. A customer may have at most 3 open orders (status pending or ready).
--   3. Cancelling an order (admin or automatic) returns its items to stock.
--      This REPLACES the earlier rule "cancellation does not restore stock".
--   4. Unpaid pay-at-store orders that are still pending/ready 3 days after
--      they were placed are cancelled automatically, and their stock returned.
--      Orders placed before this migration are NOT auto-expired (grandfathered).
--   5. Only pay-at-store ('cod') orders are accepted while online payment is off.
--
-- Also fixes: the stock check in migration 14 only locked rows that already
-- had insufficient stock; all requested inventory rows are now locked first.
--
-- Unchanged: server-side pricing, address ownership and block checks,
-- idempotency (13), address_id on orders (15), admin-only order actions.
-- ─────────────────────────────────────────────────────────────────────────────

begin;

-- ── 1. Per-product limit ──
alter table public.products
  add column if not exists max_per_order integer;

alter table public.products
  drop constraint if exists products_max_per_order_positive;
alter table public.products
  add constraint products_max_per_order_positive check (max_per_order is null or max_per_order > 0);

comment on column public.products.max_per_order is
  'Maximum quantity of this product (all variants together) in one order. NULL = only limited by stock.';

-- ── Settings for this migration's rules ──
create table if not exists public.order_rules (
  id boolean primary key default true check (id),
  max_open_orders_per_customer integer not null default 3 check (max_open_orders_per_customer > 0),
  unpaid_expiry_days integer not null default 3 check (unpaid_expiry_days > 0),
  expiry_applies_from timestamptz not null default now()
);
insert into public.order_rules (id) values (true) on conflict (id) do nothing;

alter table public.order_rules enable row level security;
alter table public.order_rules force row level security;
drop policy if exists "order_rules_admin_select" on public.order_rules;
create policy "order_rules_admin_select" on public.order_rules
  for select to authenticated using (public.is_admin());
revoke all on public.order_rules from anon;

-- ── Shared helper: return an order's items to stock ──
create or replace function public.restore_order_stock(p_order_id uuid)
returns void
language sql
security definer
set search_path = public
as $$
  update public.inventory inv
  set stock = inv.stock + oi.quantity,
      updated_at = now()
  from (
    select variant_id, sum(quantity)::integer as quantity
    from public.order_items
    where order_id = p_order_id and variant_id is not null
    group by variant_id
  ) oi
  where inv.variant_id = oi.variant_id;
$$;

revoke all on function public.restore_order_stock(uuid) from public, anon, authenticated;

-- ── 2. Checkout with limits ──
create or replace function public.create_order_with_items(p_payload jsonb)
returns table (
  order_id uuid,
  total_amount numeric
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_auth_user_id uuid := auth.uid();
  v_user_id uuid := (p_payload ->> 'user_id')::uuid;
  v_address_id uuid := (p_payload ->> 'address_id')::uuid;
  v_payment_method text := lower(trim(p_payload ->> 'payment_method'));
  v_idempotency_key text := nullif(trim(p_payload ->> 'idempotency_key'), '');
  v_order_id uuid;
  v_total numeric(12,2);
  v_input_count integer;
  v_resolved_count integer;
  v_blocked boolean;
  v_open_orders integer;
  v_max_open integer;
  v_over_limit record;
begin
  -- ── Auth checks ──
  if v_auth_user_id is null then
    raise exception 'Authentication required';
  end if;

  if v_user_id is null then
    raise exception 'user_id is required';
  end if;

  if v_auth_user_id <> v_user_id then
    raise exception 'You can only create orders for yourself';
  end if;

  -- ── Idempotency: a retry returns the order already created ──
  if v_idempotency_key is not null then
    select o.id, o.total_amount
    into v_order_id, v_total
    from public.orders o
    where o.user_id = v_user_id
      and o.idempotency_key = v_idempotency_key;

    if found then
      return query select v_order_id, v_total;
      return;
    end if;
  end if;

  if v_address_id is null then
    raise exception 'address_id is required';
  end if;

  if v_payment_method is distinct from 'cod' then
    raise exception 'Only pay-at-store orders are accepted';
  end if;

  if not (p_payload ? 'items') then
    raise exception 'items is required';
  end if;

  if jsonb_typeof(p_payload -> 'items') <> 'array' then
    raise exception 'items must be an array';
  end if;

  if jsonb_array_length(p_payload -> 'items') = 0 then
    raise exception 'items cannot be empty';
  end if;

  -- ── User check (row lock serializes this customer's concurrent checkouts) ──
  select u.is_blocked
  into v_blocked
  from public.users u
  where u.id = v_user_id
  for update;

  if not found then
    raise exception 'User not found';
  end if;

  if v_blocked then
    raise exception 'Blocked users cannot place orders';
  end if;

  -- ── Open-order limit ──
  select coalesce((select r.max_open_orders_per_customer from public.order_rules r where r.id), 3)
  into v_max_open;

  select count(*)
  into v_open_orders
  from public.orders o
  where o.user_id = v_user_id
    and o.status in ('pending', 'ready');

  if v_open_orders >= v_max_open then
    raise exception 'Open order limit reached: you can have at most % open orders. Collect or cancel an existing order first.', v_max_open;
  end if;

  -- ── Address ownership ──
  perform 1
  from public.addresses a
  where a.id = v_address_id
    and a.user_id = v_user_id;

  if not found then
    raise exception 'Address does not belong to user';
  end if;

  -- ── Validate raw items from payload ──
  if exists (
    select 1
    from jsonb_to_recordset(p_payload -> 'items') as x(
      product_id uuid,
      variant_id uuid,
      quantity integer
    )
    where x.product_id is null
       or x.variant_id is null
       or x.quantity is null
       or x.quantity <= 0
  ) then
    raise exception 'Each item must contain valid product_id, variant_id, and quantity > 0';
  end if;

  -- ── Aggregate duplicate variant rows ──
  select count(*)
  into v_input_count
  from (
    select x.product_id, x.variant_id
    from jsonb_to_recordset(p_payload -> 'items') as x(
      product_id uuid,
      variant_id uuid,
      quantity integer
    )
    group by x.product_id, x.variant_id
  ) agg;

  -- ── Resolve items against DB ──
  select count(*)
  into v_resolved_count
  from (
    select ci.product_id, ci.variant_id
    from (
      select x.product_id, x.variant_id
      from jsonb_to_recordset(p_payload -> 'items') as x(
        product_id uuid,
        variant_id uuid,
        quantity integer
      )
      group by x.product_id, x.variant_id
    ) ci
    join public.products p
      on p.id = ci.product_id and p.is_active = true
    join public.product_variants pv
      on pv.id = ci.variant_id and pv.product_id = ci.product_id
    join public.inventory inv
      on inv.variant_id = ci.variant_id
  ) resolved;

  if v_resolved_count <> v_input_count then
    raise exception 'One or more items are invalid, inactive, or missing inventory';
  end if;

  -- ── Per-product limit (all variants of a product together) ──
  select p.name, p.max_per_order, sum(x.quantity)::integer as quantity
  into v_over_limit
  from jsonb_to_recordset(p_payload -> 'items') as x(
    product_id uuid,
    variant_id uuid,
    quantity integer
  )
  join public.products p on p.id = x.product_id
  where p.max_per_order is not null
  group by p.id, p.name, p.max_per_order
  having sum(x.quantity) > p.max_per_order
  limit 1;

  if found then
    raise exception 'Order limit exceeded: at most % of "%" per order', v_over_limit.max_per_order, v_over_limit.name;
  end if;

  -- ── Lock ALL requested inventory rows, then check stock ──
  perform 1
  from public.inventory inv
  where inv.variant_id in (
    select x.variant_id
    from jsonb_to_recordset(p_payload -> 'items') as x(
      product_id uuid,
      variant_id uuid,
      quantity integer
    )
  )
  order by inv.variant_id
  for update;

  if exists (
    select 1
    from (
      select x.variant_id, sum(x.quantity)::integer as quantity
      from jsonb_to_recordset(p_payload -> 'items') as x(
        product_id uuid,
        variant_id uuid,
        quantity integer
      )
      group by x.variant_id
    ) ci
    join public.inventory inv on inv.variant_id = ci.variant_id
    where inv.stock < ci.quantity
  ) then
    raise exception 'Insufficient stock for one or more variants';
  end if;

  -- ── Calculate total (server-side prices) ──
  select coalesce(sum(ci.quantity * pv.price), 0)::numeric(12,2)
  into v_total
  from (
    select x.product_id, x.variant_id, sum(x.quantity)::integer as quantity
    from jsonb_to_recordset(p_payload -> 'items') as x(
      product_id uuid,
      variant_id uuid,
      quantity integer
    )
    group by x.product_id, x.variant_id
  ) ci
  join public.product_variants pv
    on pv.id = ci.variant_id and pv.product_id = ci.product_id;

  -- ── Create order (with address_id and idempotency race catch) ──
  begin
    insert into public.orders (
      user_id,
      address_id,
      total_amount,
      status,
      payment_status,
      idempotency_key
    )
    values (
      v_user_id,
      v_address_id,
      v_total,
      'pending',
      'cod',
      v_idempotency_key
    )
    returning id into v_order_id;
  exception
    when unique_violation then
      if v_idempotency_key is not null then
        select o.id, o.total_amount
        into v_order_id, v_total
        from public.orders o
        where o.user_id = v_user_id
          and o.idempotency_key = v_idempotency_key;

        if found then
          return query select v_order_id, v_total;
          return;
        end if;
      end if;
      raise;
  end;

  -- ── Create order items ──
  insert into public.order_items (
    order_id,
    product_id,
    variant_id,
    quantity,
    price
  )
  select
    v_order_id,
    ci.product_id,
    ci.variant_id,
    ci.quantity,
    pv.price
  from (
    select x.product_id, x.variant_id, sum(x.quantity)::integer as quantity
    from jsonb_to_recordset(p_payload -> 'items') as x(
      product_id uuid,
      variant_id uuid,
      quantity integer
    )
    group by x.product_id, x.variant_id
  ) ci
  join public.product_variants pv
    on pv.id = ci.variant_id and pv.product_id = ci.product_id;

  -- ── Deduct inventory ──
  update public.inventory inv
  set
    stock = inv.stock - ci.quantity,
    updated_at = now()
  from (
    select x.variant_id, sum(x.quantity)::integer as quantity
    from jsonb_to_recordset(p_payload -> 'items') as x(
      product_id uuid,
      variant_id uuid,
      quantity integer
    )
    group by x.variant_id
  ) ci
  where inv.variant_id = ci.variant_id;

  -- ── Create payment record ──
  insert into public.payments (
    order_id,
    amount,
    status,
    provider,
    transaction_id,
    created_at
  )
  values (
    v_order_id,
    v_total,
    'pending',
    'cod',
    null,
    now()
  );

  return query select v_order_id, v_total;
end;
$$;

revoke all on function public.create_order_with_items(jsonb) from public;
revoke all on function public.create_order_with_items(jsonb) from anon;
grant execute on function public.create_order_with_items(jsonb) to authenticated;

-- ── 3. Admin cancel returns stock ──
create or replace function public.mark_order_cancelled(
  p_order_id uuid
)
returns table (
  order_id uuid,
  status text,
  payment_status text
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_status text;
  v_payment_status text;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  if not public.is_admin() then
    raise exception 'Only admin can cancel orders';
  end if;

  select o.status, o.payment_status
  into v_status, v_payment_status
  from public.orders o
  where o.id = p_order_id
  for update;

  if not found then
    raise exception 'Order not found';
  end if;

  if v_status = 'cancelled' then
    return query
    select o.id, o.status, o.payment_status
    from public.orders o
    where o.id = p_order_id;
    return;
  end if;

  if v_status not in ('pending', 'ready') then
    raise exception 'Only pending or ready orders can be cancelled';
  end if;

  if v_payment_status = 'paid' then
    raise exception 'Paid orders cannot be cancelled with this v1 flow';
  end if;

  update public.orders
  set
    status = 'cancelled',
    payment_status = 'failed'
  where id = p_order_id;

  update public.payments
  set status = 'failed'
  where id = (
    select p.id
    from public.payments p
    where p.order_id = p_order_id
      and p.status = 'pending'
    order by p.created_at desc
    limit 1
  );

  -- Business rule 3: return the items to stock (same transaction).
  perform public.restore_order_stock(p_order_id);

  return query
  select o.id, o.status, o.payment_status
  from public.orders o
  where o.id = p_order_id;
end;
$$;

revoke all on function public.mark_order_cancelled(uuid) from public;
revoke all on function public.mark_order_cancelled(uuid) from anon;
grant execute on function public.mark_order_cancelled(uuid) to authenticated;

-- ── 4. Automatic expiry of unpaid orders ──
create or replace function public.expire_unpaid_orders()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_rules record;
  v_order record;
  v_count integer := 0;
begin
  select r.unpaid_expiry_days, r.expiry_applies_from
  into v_rules
  from public.order_rules r
  where r.id;

  if not found then
    return 0;
  end if;

  for v_order in
    select o.id
    from public.orders o
    where o.status in ('pending', 'ready')
      and o.payment_status = 'cod'
      and o.created_at >= v_rules.expiry_applies_from
      and o.created_at < now() - make_interval(days => v_rules.unpaid_expiry_days)
    order by o.created_at
    for update skip locked
  loop
    update public.orders
    set status = 'cancelled',
        payment_status = 'failed'
    where id = v_order.id;

    update public.payments
    set status = 'failed'
    where order_id = v_order.id
      and status = 'pending';

    perform public.restore_order_stock(v_order.id);
    v_count := v_count + 1;
  end loop;

  return v_count;
end;
$$;

revoke all on function public.expire_unpaid_orders() from public, anon, authenticated;

commit;

-- ── 5. Schedule the expiry job hourly (pg_cron) ──
-- Run separately after the transaction above. Re-running is safe.
create extension if not exists pg_cron;

select cron.unschedule(jobid)
from cron.job
where jobname = 'expire-unpaid-orders';

select cron.schedule('expire-unpaid-orders', '17 * * * *', $$select public.expire_unpaid_orders();$$);

-- ── Verification (run manually) ──
-- select column_name from information_schema.columns where table_name = 'products' and column_name = 'max_per_order';
-- select * from public.order_rules;
-- select jobname, schedule, active from cron.job where jobname = 'expire-unpaid-orders';
-- Customer-role tests (inside a transaction that ends in ROLLBACK):
--   4th open order rejected; quantity above max_per_order rejected; 'razorpay' rejected;
--   admin cancel returns stock; expire_unpaid_orders() cancels a backdated order and returns stock.
--
-- Rollback (restores previous behaviour; re-apply 15 for the old checkout and 05 for the old cancel):
--   select cron.unschedule('expire-unpaid-orders');
--   drop function if exists public.expire_unpaid_orders();
--   -- then re-run 05_rpc_pay_at_store.sql (mark_order_cancelled) and 15_order_address_reference.sql
