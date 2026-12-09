# Spin & Win (retired)

Spin & Win was replaced by Tranex Gift Codes in December 2026. Members now redeem one-time admin-issued codes for wallet credits; the admin controls the inclusive whole-naira value range (default ₦30–₦300).

The retirement migration in `supabase/migrations/20261209134222_admin_gift_codes_and_retire_spin.sql` removes the successful-deposit trigger and revokes execution of the spin-claim RPC. The legacy `spin.html` URL redirects to Gift Code, and `/api/spin` is no longer registered. No new spin rewards should be issued.

The historical `public.spin_opportunities` table and completed `spin_reward` transactions are intentionally retained for reconciliation. Do not delete or backfill them as part of the Gift Code rollout. The original schema change remains in `supabase/migrations/20261201120000_spin_and_win_referral_rewards.sql`.
