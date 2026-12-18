-- ─────────────────────────────────────────────────────────────────────────────
-- Migration 18: Remove billing-software staging leftovers from the website DB
--
-- Apply after 17, with the owner's final approval for production.
--
-- Background: on 2026-10-04 this website database (vqinoqumoirrptobxhvk) was
-- used as a *staging* database for the separate Uphar Billing Software
-- (see D:/Antigravity/Uphar_Billing_Software/phase_4_2_b_supabase_staging_verification.md).
-- That left 11 POS tables and public.auth_shop_id() behind. The billing app's
-- real database is the "UPHAR" project (fribkliummvsewbvzpvj); nothing in the
-- website uses these objects.
--
-- Security reason (audit finding D-01): auth_shop_id() trusts user_metadata,
-- which every signed-in website customer can edit, so the shop-scoped RLS on
-- these tables could be bypassed if they ever held data.
--
-- Also removes the empty leftover test table public._test_m.
--
-- Safety: aborts without dropping anything if any of these tables has rows.
-- Verified on 2026-12-18: all empty; no views, triggers or foreign keys from
-- website tables depend on them; only auth_shop_id() references them.
-- ─────────────────────────────────────────────────────────────────────────────

begin;

do $$
declare
  t text;
  n bigint;
begin
  foreach t in array array[
    'bills', 'bill_items', 'customers', 'cash_entries', 'held_bills', 'items',
    'returns', 'return_items', 'settings', 'stock_transactions', 'sync_log', '_test_m'
  ] loop
    if to_regclass('public.' || t) is not null then
      execute format('select count(*) from public.%I', t) into n;
      if n > 0 then
        raise exception 'Migration 18 aborted: public.% has % rows. Nothing was dropped.', t, n;
      end if;
    end if;
  end loop;
end
$$;

-- Children first, then parents (CASCADE only removes their own constraints/policies).
drop table if exists public.return_items cascade;
drop table if exists public.returns cascade;
drop table if exists public.bill_items cascade;
drop table if exists public.held_bills cascade;
drop table if exists public.bills cascade;
drop table if exists public.stock_transactions cascade;
drop table if exists public.cash_entries cascade;
drop table if exists public.customers cascade;
drop table if exists public.items cascade;
drop table if exists public.settings cascade;
drop table if exists public.sync_log cascade;
drop table if exists public._test_m cascade;

drop function if exists public.auth_shop_id();

commit;

-- Verification:
--   select to_regclass('public.bills'), to_regclass('public.settings'), to_regprocedure('public.auth_shop_id()');  -- all NULL
--   Supabase security advisors: the auth_shop_id warnings and the _test_m notice disappear.
-- The 3 staging test sign-in users (with shop_id in their metadata) are NOT removed here;
-- removing auth users is a separate, owner-approved step.
