-- ─────────────────────────────────────────────────────────────────────────────
-- Migration 16: Lock down direct order inserts
--
-- Status: applied to the production Supabase project on 2026-12-18, with the
-- owner's approval, together with migration 12 (secure confirm_payment).
-- Verified in a rolled-back test transaction: checkout still creates orders;
-- direct customer inserts into orders / order_items are rejected by RLS.
-- For any other environment, apply after 01–15 in the Supabase SQL editor.
--
-- Business rule affected (authorization / orders / pricing):
--   BEFORE: any signed-in, non-blocked customer could INSERT straight into
--           public.orders and public.order_items through the REST API, choosing
--           their own total_amount, price, status and payment_status
--           (e.g. a ₹0 order already marked 'delivered' / 'paid'), without
--           any stock deduction.
--   AFTER:  customers can create orders ONLY through the checkout function
--           public.create_order_with_items(), which prices items from the
--           database, checks stock and address ownership, and deducts
--           inventory. Admins keep direct insert access.
--
-- Unchanged: customers can still READ their own orders and order items; all
-- order UPDATE/DELETE rules; the checkout function itself.
--
-- Why checkout keeps working: create_order_with_items is SECURITY DEFINER and
-- already writes to tables whose policies only allow admins (payments insert,
-- inventory update), so its owner role must bypass RLS. The pre-flight check
-- below verifies that and aborts the migration if it is not true, so this
-- change cannot silently break checkout.
-- ─────────────────────────────────────────────────────────────────────────────

begin;

-- ── Pre-flight: the checkout function's owner must bypass RLS ──
do $$
declare
  v_bypasses boolean;
begin
  select bool_and(r.rolbypassrls or r.rolsuper)
  into v_bypasses
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  join pg_roles r on r.oid = p.proowner
  where n.nspname = 'public'
    and p.proname = 'create_order_with_items';

  if v_bypasses is null then
    raise exception 'Migration 16 aborted: public.create_order_with_items() not found. Apply migrations 04 and 13–15 first.';
  end if;

  if not v_bypasses then
    raise exception 'Migration 16 aborted: the owner of create_order_with_items() does not bypass RLS, so removing the customer insert policies would break checkout.';
  end if;
end;
$$;

-- ── orders: admin-only direct inserts ──
drop policy if exists "orders_customer_insert_own" on public.orders;
drop policy if exists "orders_admin_insert" on public.orders;
create policy "orders_admin_insert"
on public.orders
for insert
to authenticated
with check (public.is_admin());

-- ── order_items: admin-only direct inserts ──
drop policy if exists "order_items_insert_own_or_admin" on public.order_items;
drop policy if exists "order_items_admin_insert" on public.order_items;
create policy "order_items_admin_insert"
on public.order_items
for insert
to authenticated
with check (public.is_admin());

commit;

-- ── Verification (run manually after applying) ──
-- 1. Only the admin insert policies should remain for these tables:
--      select tablename, policyname, cmd, with_check
--      from pg_policies
--      where schemaname = 'public'
--        and tablename in ('orders', 'order_items')
--        and cmd = 'INSERT';
--    Expected: orders_admin_insert, order_items_admin_insert (with_check = is_admin()).
--
-- 2. As a signed-in CUSTOMER (from the storefront or a test client), a direct
--    insert should now fail with "new row violates row-level security policy":
--      supabase.from("orders").insert({ user_id: <own id>, total_amount: 0 })
--
-- 3. A normal storefront checkout (Cart > Checkout > Place pickup order) should
--    still succeed. Use a development project or a test account, not a real
--    customer order.
--
-- Rollback (restores the previous, less secure behavior):
--      drop policy if exists "orders_admin_insert" on public.orders;
--      create policy "orders_customer_insert_own" on public.orders
--        for insert to authenticated
--        with check (((user_id = auth.uid()) and public.is_current_user_blocked() = false) or public.is_admin());
--      drop policy if exists "order_items_admin_insert" on public.order_items;
--      create policy "order_items_insert_own_or_admin" on public.order_items
--        for insert to authenticated
--        with check (public.is_admin() or public.owns_order(order_id));
