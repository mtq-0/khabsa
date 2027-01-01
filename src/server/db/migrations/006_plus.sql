-- KHABSA PLUS subscriptions (MyFatoorah). One row per checkout; a player has at most one active subscription.
create table if not exists plus_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  plan text not null check (plan in ('weekly', 'monthly')),
  status text not null default 'pending' check (status in ('pending', 'active', 'canceled', 'payment_failed', 'expired')),
  auto_renew boolean not null default false,
  recurring_id text,
  period_end timestamptz,
  canceled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists plus_subscriptions_user_idx on plus_subscriptions (user_id, created_at desc);
create unique index if not exists plus_subscriptions_recurring_key on plus_subscriptions (recurring_id) where recurring_id is not null;
-- at most one live subscription per player
create unique index if not exists plus_subscriptions_one_live on plus_subscriptions (user_id) where status = 'active';

-- Every invoice (the first payment and each renewal). invoice_id is unique, so a renewal is never counted twice.
create table if not exists plus_payments (
  id uuid primary key default gen_random_uuid(),
  subscription_id uuid not null references plus_subscriptions(id) on delete cascade,
  user_id uuid not null references users(id) on delete cascade,
  kind text not null check (kind in ('initial', 'renewal')),
  invoice_id text unique,
  payment_id text,
  amount numeric(10, 3) not null,
  currency text not null,
  status text not null default 'pending' check (status in ('pending', 'paid', 'failed', 'canceled')),
  created_at timestamptz not null default now(),
  paid_at timestamptz
);
create index if not exists plus_payments_user_idx on plus_payments (user_id, created_at desc);

-- what MyFatoorah told us about the account (e.g. whether Recurring is enabled)
create table if not exists plus_state (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

alter table plus_subscriptions enable row level security;
alter table plus_payments enable row level security;
alter table plus_state enable row level security;
