-- Business Data complete Supabase setup.
-- Run this entire file once in the Supabase SQL Editor.

-- Business Data Supabase schema. Run in the Supabase SQL Editor.
-- Create exactly one Auth user manually, with email sartajahmad693@gmail.com.
create extension if not exists pgcrypto;

create table if not exists public.owners (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  whatsapp_number text not null default '',
  photo_url text,
  total_investment numeric(12,2) not null default 0,
  created_at timestamptz not null default now()
);
alter table public.owners add column if not exists whatsapp_number text not null default '';

create table if not exists public.users (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  whatsapp_number text not null,
  tracking_id text not null unique,
  photo_url text,
  created_at timestamptz not null default now()
);
create table if not exists public.deals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  mobile_model text not null,
  actual_amount numeric(12,2) not null check (actual_amount >= 0),
  markup_percentage numeric(5,2) not null default 0 check (markup_percentage >= 0),
  total_price numeric(12,2) not null check (total_price >= 0),
  advance_paid numeric(12,2) not null default 0 check (advance_paid >= 0),
  monthly_installment numeric(12,2) not null default 0 check (monthly_installment >= 0),
  pending_amount numeric(12,2) not null default 0 check (pending_amount >= 0),
  start_date date not null default current_date
);
create table if not exists public.installments (
  id uuid primary key default gen_random_uuid(),
  deal_id uuid not null references public.deals(id) on delete cascade,
  month_name text not null,
  amount_paid numeric(12,2) not null default 0 check (amount_paid >= 0),
  is_paid boolean not null default false,
  payment_date date,
  profit_generated numeric(12,2) not null default 0,
  unique(deal_id, month_name)
);
create table if not exists public.owner_profits (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.owners(id) on delete cascade,
  installment_id uuid not null references public.installments(id) on delete cascade,
  profit_amount numeric(12,2) not null default 0,
  created_at timestamptz not null default now(),
  unique(owner_id, installment_id)
);

create or replace function public.distribute_installment_profit()
returns trigger language plpgsql security invoker set search_path = public as $$
declare owner_count integer; share numeric;
begin
  if new.is_paid = true and (tg_op = 'INSERT' or (tg_op = 'UPDATE' and old.is_paid is distinct from true)) then
    select count(*) into owner_count from public.owners;
    if owner_count > 0 then
      share := round(coalesce(new.profit_generated, 0) / owner_count, 2);
      insert into public.owner_profits(owner_id, installment_id, profit_amount)
      select id, new.id, share from public.owners
      on conflict (owner_id, installment_id) do update set profit_amount = excluded.profit_amount;
    end if;
  end if;
  return new;
end; $$;
drop trigger if exists installment_profit_distribution on public.installments;
create trigger installment_profit_distribution
after insert or update on public.installments
for each row execute function public.distribute_installment_profit();

-- The frontend calls this RPC. It validates the deal, prevents duplicate approval,
-- calculates profit from the deal markup, inserts/updates the month, and deducts pending
-- in one transaction. The trigger above divides profit equally among all owners in the database.
create or replace function public.approve_installment(p_deal_id uuid, p_month_name text, p_amount numeric)
returns jsonb language plpgsql security invoker set search_path = public as $$
declare deal_row public.deals%rowtype; existing public.installments%rowtype; remaining numeric; profit numeric; saved public.installments%rowtype;
begin
  if p_amount is null or p_amount <= 0 then raise exception 'Payment amount must be greater than zero'; end if;
  select * into deal_row from public.deals where id = p_deal_id for update;
  if not found then raise exception 'Deal not found'; end if;
  select * into existing from public.installments where deal_id = p_deal_id and month_name = p_month_name for update;
  if found and existing.is_paid then raise exception 'This installment is already paid'; end if;
  if p_amount > deal_row.pending_amount then raise exception 'Payment exceeds the remaining pending amount'; end if;
  profit := round(p_amount * deal_row.markup_percentage / 100, 2);
  insert into public.installments(deal_id, month_name, amount_paid, is_paid, payment_date, profit_generated)
  values (p_deal_id, p_month_name, p_amount, true, current_date, profit)
  on conflict (deal_id, month_name) do update set amount_paid = excluded.amount_paid, is_paid = true, payment_date = excluded.payment_date, profit_generated = excluded.profit_generated
  returning * into saved;
  update public.deals set pending_amount = greatest(0, pending_amount - p_amount) where id = p_deal_id returning pending_amount into remaining;
  return jsonb_build_object('installment_id', saved.id, 'pending_amount', remaining, 'profit_generated', profit);
end; $$;
revoke execute on function public.approve_installment(uuid, text, numeric) from public;
grant execute on function public.approve_installment(uuid, text, numeric) to authenticated;

alter table public.owners enable row level security;
alter table public.users enable row level security;
alter table public.deals enable row level security;
alter table public.installments enable row level security;
alter table public.owner_profits enable row level security;

drop policy if exists "admin only owners" on public.owners;
drop policy if exists "admin only users" on public.users;
drop policy if exists "admin only deals" on public.deals;
drop policy if exists "admin only installments" on public.installments;
drop policy if exists "admin only owner profits" on public.owner_profits;
create policy "admin only owners" on public.owners for all using (lower(auth.jwt() ->> 'email') = lower('sartajahmad693@gmail.com')) with check (lower(auth.jwt() ->> 'email') = lower('sartajahmad693@gmail.com'));
create policy "admin only users" on public.users for all using (lower(auth.jwt() ->> 'email') = lower('sartajahmad693@gmail.com')) with check (lower(auth.jwt() ->> 'email') = lower('sartajahmad693@gmail.com'));
create policy "admin only deals" on public.deals for all using (lower(auth.jwt() ->> 'email') = lower('sartajahmad693@gmail.com')) with check (lower(auth.jwt() ->> 'email') = lower('sartajahmad693@gmail.com'));
create policy "admin only installments" on public.installments for all using (lower(auth.jwt() ->> 'email') = lower('sartajahmad693@gmail.com')) with check (lower(auth.jwt() ->> 'email') = lower('sartajahmad693@gmail.com'));
create policy "admin only owner profits" on public.owner_profits for all using (lower(auth.jwt() ->> 'email') = lower('sartajahmad693@gmail.com')) with check (lower(auth.jwt() ->> 'email') = lower('sartajahmad693@gmail.com'));


-- Public read is required for the owner avatars shown in the private dashboard.
insert into storage.buckets (id, name, public)
values ('owner-photos', 'owner-photos', true)
on conflict (id) do update set public = true;

insert into storage.buckets (id, name, public)
values ('user-photos', 'user-photos', true)
on conflict (id) do update set public = true;

drop policy if exists "admin can upload owner photos" on storage.objects;
drop policy if exists "admin can update owner photos" on storage.objects;
drop policy if exists "admin can delete owner photos" on storage.objects;
create policy "admin can upload owner photos" on storage.objects for insert to authenticated
with check (bucket_id = 'owner-photos' and lower(auth.jwt() ->> 'email') = lower('sartajahmad693@gmail.com'));
create policy "admin can update owner photos" on storage.objects for update to authenticated
using (bucket_id = 'owner-photos' and lower(auth.jwt() ->> 'email') = lower('sartajahmad693@gmail.com'))
with check (bucket_id = 'owner-photos' and lower(auth.jwt() ->> 'email') = lower('sartajahmad693@gmail.com'));
create policy "admin can delete owner photos" on storage.objects for delete to authenticated
using (bucket_id = 'owner-photos' and lower(auth.jwt() ->> 'email') = lower('sartajahmad693@gmail.com'));

drop policy if exists "admin can upload user photos" on storage.objects;
drop policy if exists "admin can update user photos" on storage.objects;
drop policy if exists "admin can delete user photos" on storage.objects;
create policy "admin can upload user photos" on storage.objects for insert to authenticated
with check (bucket_id = 'user-photos' and lower(auth.jwt() ->> 'email') = lower('sartajahmad693@gmail.com'));
create policy "admin can update user photos" on storage.objects for update to authenticated
using (bucket_id = 'user-photos' and lower(auth.jwt() ->> 'email') = lower('sartajahmad693@gmail.com'))
with check (bucket_id = 'user-photos' and lower(auth.jwt() ->> 'email') = lower('sartajahmad693@gmail.com'));
create policy "admin can delete user photos" on storage.objects for delete to authenticated
using (bucket_id = 'user-photos' and lower(auth.jwt() ->> 'email') = lower('sartajahmad693@gmail.com'));
