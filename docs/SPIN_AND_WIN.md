# Spin & Win

## Member behavior

- The shared member navigation includes Spin & Win as its center feature; the page is available to signed-in members.
- A member earns one spin for each successful deposit completed by a directly referred member. The trigger is the `transactions` transition to `completed`, so both a valid MGM Pay callback and an administrator-approved manual deposit use the same qualification event.
- Existing completed deposits are not backfilled. Pending and rejected deposits do not create opportunities.
- Each spin result is selected in the database, credited to the referrer's available wallet balance, and written as a completed `spin_reward` transaction. Repeating the same opportunity request returns its original result without a second credit.
- Only eligible unclaimed opportunities can be spun. Admin impersonation sessions cannot spin.

## Prize configuration

The default wheel segments are ₦30, ₦50, ₦65, ₦90, ₦125, ₦180, ₦250 and ₦300. Administrators can change the comma-separated amounts under Admin → Settings → Spin & Win prize amounts. The server accepts 2–16 positive amounts, no more than two decimal places, up to ₦1,000,000 per segment. Each segment slot is equally likely; repeated amounts represent repeated slots. The database uses cryptographically secure UUID bytes with rejection sampling to avoid modulo bias.

## Database deployment

Apply `supabase/migrations/20261201120000_spin_and_win_referral_rewards.sql` to the Supabase project before deploying the matching application commit. The migration creates the opportunity ledger and claim RPC, adds a success-deposit trigger, seeds the defaults without overwriting a current prize list, and updates member-read RLS for the prize setting. The canonical `supabase/schema.sql` contains the same objects for fresh project setup.
