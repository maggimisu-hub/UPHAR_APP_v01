-- ─────────────────────────────────────────────────────────────────────────────
-- Migration 15: Order Address Reference — Relational Address Link on Orders
-- 
-- Status: already applied to the production Supabase project (verified on
-- 2026-12-18: orders.address_id exists and create_order_with_items stores it).
-- For any other environment, apply after 01–14 in the Supabase SQL editor.
--
-- Problem (BUG-02):
-- public.orders did not persist address_id. The checkout flow creates an address
-- record and passes address_id to create_order_with_items, and the RPC validates
-- user ownership of that address. However, the INSERT INTO public.orders statement
-- omitted address_id, leaving customer order-history logic dependent on an unsafe
-- timestamp heuristic (order time + 60s matching).
--
-- Fix:
-- 1. Add `address_id uuid` column to `public.orders` with a foreign key referencing
--    `public.addresses(id) ON DELETE SET NULL`. Existing historical orders are
--    preserved safely as NULL without mutating or deleting commercial records.
-- 2. Create index `idx_orders_address_id` on `public.orders(address_id)`.
-- 3. Replace `create_order_with_items(p_payload jsonb)` to persist `v_address_id`
--    directly into `public.orders(address_id)` upon order creation.
-- 4. Preserve ALL existing behavior:
--    - Address ownership validation (address must belong to authenticated user)
--    - User block validation
--    - Row-level inventory locking (SELECT ... FOR UPDATE OF inv)
--    - Order idempotency key deduplication and concurrency protection
--    - Server-authoritative catalog pricing from product_variants
--    - Pay-at-store COD and pending payment record creation
-- ─────────────────────────────────────────────────────────────────────────────

-- 1. Add foreign key column if it does not already exist
alter table public.orders
add column if not exists address_id uuid references public.addresses(id) on delete set null;

-- 2. Create index for fast joins and foreign key lookups
create index if not exists idx_orders_address_id
on public.orders (address_id);

-- 3. Update create_order_with_items to persist address_id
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

  -- ── Check Idempotency First (Pre-flight check) ──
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

  if v_payment_method not in ('razorpay', 'cod') then
    raise exception 'payment_method must be razorpay or cod';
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

  -- ── User check ──
  select u.is_blocked
  into v_blocked
  from public.users u
  where u.id = v_user_id;

  if not found then
    raise exception 'User not found';
  end if;

  if v_blocked then
    raise exception 'Blocked users cannot place orders';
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

  -- ── Resolve items against DB (price + stock) ──
  select count(*)
  into v_resolved_count
  from (
    select ci.product_id, ci.variant_id
    from (
      select x.product_id, x.variant_id, sum(x.quantity)::integer as quantity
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

  -- ── Stock check WITH row-level locking ──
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
    for update of inv
  ) then
    raise exception 'Insufficient stock for one or more variants';
  end if;

  -- ── Calculate total ──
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
      case when v_payment_method = 'cod' then 'cod' else 'pending' end,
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
    v_payment_method,
    null,
    now()
  );

  return query select v_order_id, v_total;
end;
$$;

revoke all on function public.create_order_with_items(jsonb) from public;
grant execute on function public.create_order_with_items(jsonb) to authenticated;
