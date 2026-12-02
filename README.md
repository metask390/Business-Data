# Business Data Admin

Private, single-admin React dashboard for a mobile installment business. The interface covers owner capital/profit visibility, user and deal records, monthly installment approvals, payment history, and WhatsApp reminders.

## Local setup

```bash
npm install
cp .env.example .env.local
npm run dev
```

Set `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, and `VITE_ADMIN_EMAIL` in `.env.local`. The configured allowlist is `sartajahmad693@gmail.com`. Create exactly one Supabase Auth user with that email; public signup is not implemented.

Run the revised [`supabase/schema.sql`](supabase/schema.sql) in the Supabase SQL Editor. It is idempotent for the tables and policies, adds owner/user WhatsApp-photo support, creates the `owner-photos` and `user-photos` Storage buckets, and creates the `approve_installment` RPC. If you ran an older version of the SQL before this review, run this revised file again so the owner column, Storage policies, RPC, and policy updates are installed.

## Live data behavior

When Supabase environment variables are present, the app loads owners, users, deals, installments, and owner profits from Supabase. There is no seeded or mock owner/user data. The Owners page can add, edit, delete, and photo-upload owner records. Creating a user inserts the user and deal and records an advance payment when one is entered. Approving a monthly installment calls `approve_installment`, which locks the deal, rejects duplicate or over-limit payments, calculates the deal's own markup profit, deducts the pending amount, and records the payment in one transaction. The database trigger then divides the generated profit equally among the owners currently stored in Supabase.

The dashboard supports year-based installment keys such as `2027 Jan`; the User Detail page can add a new year without changing the deal or profit rules. Supabase is required for production data, authentication, owner management, and storage. If the environment variables are absent, the app does not connect to a database and must not be used as a production workspace.

## Vercel

Import this repository into Vercel, use the default Vite build settings (`npm run build`, output `dist`), and add the three `VITE_` variables in Project Settings. Add the Vercel URL to Supabase Auth URL Configuration. Never commit `.env.local`, service-role keys, or passwords.

## Security

The browser rejects every email except `sartajahmad693@gmail.com` before attempting authentication, and a Supabase session is accepted only when its verified email matches that allowlist. There is no signup UI. RLS policies enforce the same email allowlist at the database layer, and the approval RPC is executable only by authenticated users. Empty database tables show clean empty states rather than fake records. Rotate any password that was previously shared in chat or documents.
