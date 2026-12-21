# Supabase Setup

Run these files in the Supabase SQL Editor in this exact order. Each file is applied by hand; nothing runs them automatically.

| # | File | What it does | Notes |
|---|------|--------------|-------|
| 1 | `sql/01_base_schema.sql` | Core tables, `is_admin()` and helper functions, new-user trigger | Required |
| 2 | `sql/02_extension_tables.sql` | Addresses, payments, collections | Required |
| 3 | `sql/03_rls_policies.sql` | Row-level security policies | Required. Its customer insert policies on `orders` / `order_items` are replaced by file 16 |
| 4 | `sql/04_rpc_checkout.sql` | `create_order_with_items()` checkout function | Required (replaced by 13–15) |
| 5 | `sql/05_rpc_pay_at_store.sql` | Admin order actions: ready, cancelled, paid and delivered | Required |
| 6 | `sql/06_rpc_payment_confirmation.sql` | `confirm_payment()` | Required (secured by file 12) |
| 7 | `sql/07_seed_data.sql` | Development auth users, catalog and inventory | **Development only. Never apply to production.** |
| 8 | `sql/08_hero_mobile_media.sql` | Mobile media columns on `hero_content` | Required |
| 9 | `sql/09_product_mrp_pricing.sql` | `mrp_price` on products and variants | Required |
| 10 | `sql/10_product_discount_percent.sql` | `discount_percent` on products and variants | Required |
| 11 | `sql/11_voice_training_rules.sql` | `voice_training_rules` table for the voice assistant | Optional. Without it, Admin > Voice Training shows a setup notice |
| 12 | `sql/12_secure_confirm_payment.sql` | Only admins can confirm payments; customers lose `EXECUTE` | **Security. Required** |
| 13 | `sql/13_order_idempotency.sql` | `orders.idempotency_key`, unique per user; checkout returns the existing order on retry | Required |
| 14 | `sql/14_inventory_concurrency.sql` | Row locking in checkout's stock check | Required |
| 15 | `sql/15_order_address_reference.sql` | `orders.address_id` link used by order details | Required |
| 16 | `sql/16_lock_down_order_inserts.sql` | Customers can create orders only through `create_order_with_items()` | **Security. Required.** Aborts safely if the checkout function cannot bypass RLS |
| 17 | `sql/17_order_limits_and_stock_release.sql` | Per-product `max_per_order`, max 3 open orders per customer, pay-at-store only, cancel returns stock, unpaid orders auto-cancel after 3 days (hourly `pg_cron` job) | Required. Run the transaction, then the `pg_cron` block at the end |
| 18 | `sql/18_remove_billing_staging_leftovers.sql` | Drops the empty billing-software staging tables and `auth_shop_id()` | Only needed where those tables exist; aborts if any has rows |

## Notes

- Do not skip or reorder files.
- Create admin auth users after running `01` through `03`, then set `role = 'admin'` in `public.users` once they have signed up.
- Auth email template "Magic link or OTP" (Authentication > Emails): subject `Uphar Shop login code: {{ .Token }}`, body in `email-templates/magic-link-or-otp.html`. Keep it code-only; a supabase.co link in the body may hurt inbox delivery.
- Auth email template "Reset password": subject `Uphar Shop password reset code: {{ .Token }}`, body in `email-templates/reset-password.html`. The site's Forgot password and Change password forms need the code; do not switch it back to a link.
- The frontend only needs the anon key. Never put the service role key in the Vite app or in any `VITE_` variable.
- Production status (2026-12-18): 12–18 are applied; 11 is not.
