# Business Data Admin

Private, single-admin React dashboard for a mobile installment business. The interface covers owner capital/profit visibility, user and deal records, monthly installment approvals, payment history, and WhatsApp reminders.

## Local setup

```bash
npm install
cp .env.example .env.local
npm run dev
```

Set `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, and `VITE_ADMIN_EMAIL` in `.env.local`. Run [`supabase/schema.sql`](supabase/schema.sql) in the Supabase SQL Editor. Create one Supabase Auth user manually; public signup is not implemented.

## Vercel

Import this repository into Vercel, use the default Vite build settings (`npm run build`, output `dist`), and add the three `VITE_` variables in Project Settings. Add your Vercel URL to Supabase Auth URL Configuration and rotate any password that was previously shared in chat or documents.

## Security

The browser login verifies the Supabase session and checks the email against `VITE_ADMIN_EMAIL`. RLS policies in the SQL file provide a second database-side boundary. Replace the placeholder email in each policy with the same admin email (the configured allowlisted account) before running the SQL. Never commit `.env.local` or passwords.
