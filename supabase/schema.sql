-- Business Data: run in Supabase SQL Editor.
-- Create exactly one Auth user manually with your chosen password, then set VITE_ADMIN_EMAIL to that email.
create extension if not exists pgcrypto;

create table if not exists public.owners (
  id uuid primary key default gen_random_uuid(), name text not null, photo_url text,
  total_investment numeric(12,2) not null default 0, created_at timestamptz not null default now()
);
create table if not exists public.users (
  id uuid primary key default gen_random_uuid(), name text not null, whatsapp_number text not null,
  tracking_id text not null unique, photo_url text, created_at timestamptz not null default now()
);
create table if not exists public.deals (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references public.users(id) on delete cascade,
  mobile_model text not null, actual_amount numeric(12,2) not null check (actual_amount >= 0),
  markup_percentage numeric(5,2) not null default 0, total_price numeric(12,2) not null,
  advance_paid numeric(12,2) not null default 0, monthly_installment numeric(12,2) not null default 0,
  pending_amount numeric(12,2) not null default 0, start_date date not null default current_date
);
create table if not exists public.installments (
  id uuid primary key default gen_random_uuid(), deal_id uuid not null references public.deals(id) on delete cascade,
  month_name text not null, amount_paid numeric(12,2) not null default 0, is_paid boolean not null default false,
  payment_date date, profit_generated numeric(12,2) not null default 0, unique(deal_id, month_name)
);
create table if not exists public.owner_profits (
  id uuid primary key default gen_random_uuid(), owner_id uuid not null references public.owners(id) on delete cascade,
  installment_id uuid not null references public.installments(id) on delete cascade,
  profit_amount numeric(12,2) not null default 0, created_at timestamptz not null default now(), unique(owner_id, installment_id)
);

create or replace function public.distribute_installment_profit() returns trigger language plpgsql as $$
declare owner_count int; share numeric;
begin
  if new.is_paid = true and (tg_op = 'INSERT' or old.is_paid is distinct from true) then
    select count(*) into owner_count from public.owners;
    if owner_count > 0 then
      share := coalesce(new.profit_generated, 0) / owner_count;
      insert into public.owner_profits(owner_id, installment_id, profit_amount)
      select id, new.id, share from public.owners
      on conflict (owner_id, installment_id) do update set profit_amount = excluded.profit_amount;
    end if;
  end if;
  return new;
end; $$;
drop trigger if exists installment_profit_distribution on public.installments;
create trigger installment_profit_distribution after insert or update on public.installments
for each row execute function public.distribute_installment_profit();

alter table public.owners enable row level security;
alter table public.users enable row level security;
alter table public.deals enable row level security;
alter table public.installments enable row level security;
alter table public.owner_profits enable row level security;

-- Replace the email below with the same VITE_ADMIN_EMAIL value if you want a database-side allowlist.
create policy "admin only owners" on public.owners for all using (lower(auth.jwt() ->> 'email') = lower('sartajahmad693@gmail.com')) with check (lower(auth.jwt() ->> 'email') = lower('sartajahmad693@gmail.com'));
create policy "admin only users" on public.users for all using (lower(auth.jwt() ->> 'email') = lower('sartajahmad693@gmail.com')) with check (lower(auth.jwt() ->> 'email') = lower('sartajahmad693@gmail.com'));
create policy "admin only deals" on public.deals for all using (lower(auth.jwt() ->> 'email') = lower('sartajahmad693@gmail.com')) with check (lower(auth.jwt() ->> 'email') = lower('sartajahmad693@gmail.com'));
create policy "admin only installments" on public.installments for all using (lower(auth.jwt() ->> 'email') = lower('sartajahmad693@gmail.com')) with check (lower(auth.jwt() ->> 'email') = lower('sartajahmad693@gmail.com'));
create policy "admin only owner profits" on public.owner_profits for all using (lower(auth.jwt() ->> 'email') = lower('sartajahmad693@gmail.com')) with check (lower(auth.jwt() ->> 'email') = lower('sartajahmad693@gmail.com'));

insert into public.owners(name, total_investment) values
  ('Owner One', 0), ('Owner Two', 0), ('Owner Three', 0), ('Owner Four', 0)
on conflict do nothing;
