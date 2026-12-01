# Spin & Win implementation plan

## Product and design

Extend the existing Opex Logistics Dispatch Terminal without changing deposit processing, authentication, or member-directory behavior beyond the new feature. Use the current amber/teal operational palette, Barlow Condensed display type, Barlow body copy, and IBM Plex Mono amounts. The reward wheel is a compact reward-selector instrument; a ledger and eligibility count make the result auditable. Keep the Spin & Win link in the exact center of the shared member footer navigation by balancing the existing links into left and right groups.

Required behavior: configured NGN prizes initially use ₦30, ₦50, ₦65, ₦90, ₦125, ₦180, ₦250 and ₦300; admins can edit 2–16 valid prize amounts; each successfully completed deposit made by a direct referral grants one spin to the referrer. Pending/rejected deposits do not qualify, and historical deposits are not backfilled. The database uses cryptographically secure unbiased selection and records a single wallet credit atomically; duplicate claims return the original result.

## Integration and project structure

- `spin.html`, `assets/js/spin.js`, `assets/css/spin.css`: signed-in member wheel, current prizes, eligibility, and reward history.
- `assets/js/app.js`, `assets/css/tranex.css`: centered shared member footer link and reward-activity styling.
- `api/spin.js`, `server.js`: authenticated eligibility/history endpoint and idempotent claim RPC route.
- `api/admin.js`, `assets/js/admin.js`: validated admin prize-list editing; reject failed deposit-approval RPCs.
- `assets/js/store.js`, `assets/js/actions.js`, `assets/js/admin-store.js`, `assets/js/transactions.js`: classify reward transaction as an incoming wallet credit.
- `supabase/migrations/20261201120000_spin_and_win_referral_rewards.sql`: opportunity trigger, RLS-protected ledger, prize setting, and atomic claim RPC. Keep `supabase/schema.sql` aligned for fresh installs.
- `docs/SPIN_AND_WIN.md`: behavior and deployment notes.

The existing static frontend and Node API remain hosted by the repository's current Render-compatible server. Apply the additive Supabase migration to the database identified in `assets/js/config.js` before deploying the matching application code.
