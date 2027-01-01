-- KHABSA on Cloudflare D1 (SQLite): the same tables, columns, keys and rules as the Postgres schema
-- (src/server/db/migrations/001–006), so the data can be copied over 1:1 with its ids.
--
-- Type mapping (Postgres -> D1):
--   uuid          TEXT, lower-case canonical form; default = a random v4 uuid (same shape as gen_random_uuid())
--   timestamptz   TEXT, ISO-8601 UTC with milliseconds 'YYYY-MM-DDTHH:MM:SS.sssZ' (sorts correctly as text)
--   jsonb         TEXT holding JSON, checked with json_valid()
--   text[]        TEXT holding a JSON array
--   boolean       INTEGER 0/1
--   bigserial     INTEGER PRIMARY KEY AUTOINCREMENT
--   numeric       TEXT decimal string (money is never a float)
--   bytea (files) the bytes live in R2 under the same key; D1 keeps the metadata row
-- Regex CHECKs become GLOB checks (D1 has no REGEXP). Row level security does not exist in D1 (only the Worker can reach it).
-- Postgres migration 003 only changed data (already applied to the data being copied), so it has no counterpart here.

-- a random v4 uuid, used as a column default
-- lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))), 2) || '-' ||
-- substr('89ab', 1 + (abs(random()) % 4), 1) || substr(lower(hex(randomblob(2))), 2) || '-' || lower(hex(randomblob(6)))

create table users (
  id text primary key default (lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))), 2) || '-' || substr('89ab', 1 + (abs(random()) % 4), 1) || substr(lower(hex(randomblob(2))), 2) || '-' || lower(hex(randomblob(6)))),
  email text,
  password_hash text,
  username text not null,
  display_name text not null,
  avatar text not null default '0-0',
  avatar_url text,
  is_guest integer not null default 1 check (is_guest in (0, 1)),
  role text not null default 'user' check (role in ('user', 'admin')),
  xp integer not null default 0 check (xp >= 0),
  settings text not null default '{}' check (json_valid(settings)),
  banned integer not null default 0 check (banned in (0, 1)),
  favorite_games text not null default '[]' check (json_valid(favorite_games) and json_type(favorite_games) = 'array'),
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  last_seen_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  constraint users_username_format check (length(username) between 3 and 24 and username not glob '*[^a-zA-Z0-9_]*'),
  constraint users_display_name_len check (length(display_name) between 1 and 24),
  constraint users_registered_has_email check (is_guest = 1 or (email is not null and password_hash is not null))
);
create unique index users_email_key on users (lower(email)) where email is not null;
create unique index users_username_key on users (lower(username));
create index users_xp_idx on users (xp desc) where is_guest = 0;

create table sessions (
  id text primary key default (lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))), 2) || '-' || substr('89ab', 1 + (abs(random()) % 4), 1) || substr(lower(hex(randomblob(2))), 2) || '-' || lower(hex(randomblob(6)))),
  user_id text not null references users(id) on delete cascade,
  token_hash text not null unique,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  expires_at text not null,
  last_used_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  user_agent text
);
create index sessions_user_idx on sessions (user_id);
create index sessions_expires_idx on sessions (expires_at);

create table games (
  id text primary key,
  enabled integer not null default 1 check (enabled in (0, 1)),
  featured integer not null default 0 check (featured in (0, 1)),
  sort integer not null default 0,
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

create table categories (
  slug text primary key check (length(slug) between 1 and 40 and slug not glob '*[^a-z0-9-]*'),
  name text not null,
  emoji text not null default '🎲',
  sort integer not null default 0
);

create table content_packs (
  id text primary key default (lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))), 2) || '-' || substr('89ab', 1 + (abs(random()) % 4), 1) || substr(lower(hex(randomblob(2))), 2) || '-' || lower(hex(randomblob(6)))),
  kind text not null,
  name text not null check (length(name) between 1 and 60),
  description text not null default '',
  owner_id text references users(id) on delete cascade,
  official integer not null default 0 check (official in (0, 1)),
  status text not null default 'active' check (status in ('active', 'pending', 'disabled')),
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
create index content_packs_owner_idx on content_packs (owner_id);

create table content_items (
  id text primary key default (lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))), 2) || '-' || substr('89ab', 1 + (abs(random()) % 4), 1) || substr(lower(hex(randomblob(2))), 2) || '-' || lower(hex(randomblob(6)))),
  kind text not null check (kind in ('word', 'question-pair', 'picture-pair', 'most-likely', 'taboo-card', 'trivia', 'draw-word')),
  category text not null references categories(slug) on update cascade,
  difficulty text not null default 'medium' check (difficulty in ('easy', 'medium', 'hard')),
  data text not null check (json_valid(data)),
  pack_id text references content_packs(id) on delete cascade,
  status text not null default 'active' check (status in ('active', 'pending', 'disabled')),
  dedupe_key text not null,
  created_by text references users(id) on delete set null,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
create index content_items_lookup_idx on content_items (kind, status, category, difficulty);
create index content_items_pack_idx on content_items (pack_id);
create unique index content_items_dedupe_key on content_items (kind, coalesce(pack_id, '00000000-0000-0000-0000-000000000000'), dedupe_key);

create table images (
  id text primary key default (lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))), 2) || '-' || substr('89ab', 1 + (abs(random()) % 4), 1) || substr(lower(hex(randomblob(2))), 2) || '-' || lower(hex(randomblob(6)))),
  storage_key text not null unique,
  mime text not null check (mime in ('image/webp', 'image/svg+xml', 'image/png', 'image/jpeg')),
  bytes integer not null check (bytes > 0),
  width integer,
  height integer,
  uploaded_by text references users(id) on delete set null,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

create table rooms (
  id text primary key default (lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))), 2) || '-' || substr('89ab', 1 + (abs(random()) % 4), 1) || substr(lower(hex(randomblob(2))), 2) || '-' || lower(hex(randomblob(6)))),
  code text not null,
  host_id text references users(id) on delete set null,
  visibility text not null default 'private' check (visibility in ('private', 'public')),
  status text not null default 'open' check (status in ('open', 'closed')),
  snapshot text not null default '{}' check (json_valid(snapshot)),
  version integer not null default 0,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  closed_at text
);
create unique index rooms_open_code_key on rooms (code) where status = 'open';
create index rooms_status_idx on rooms (status, updated_at);

create table room_members (
  room_id text not null references rooms(id) on delete cascade,
  user_id text not null references users(id) on delete cascade,
  joined_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  left_at text,
  kicked integer not null default 0 check (kicked in (0, 1)),
  primary key (room_id, user_id)
);
create index room_members_user_idx on room_members (user_id);

create table matches (
  id text primary key default (lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))), 2) || '-' || substr('89ab', 1 + (abs(random()) % 4), 1) || substr(lower(hex(randomblob(2))), 2) || '-' || lower(hex(randomblob(6)))),
  room_id text references rooms(id) on delete set null,
  game_id text not null,
  host_id text references users(id) on delete set null,
  started_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  ended_at text,
  results text check (results is null or json_valid(results)),
  player_count integer not null default 0
);
create index matches_game_idx on matches (game_id, started_at desc);
create index matches_host_idx on matches (host_id) where ended_at is not null;

create table match_players (
  match_id text not null references matches(id) on delete cascade,
  user_id text not null references users(id) on delete cascade,
  score integer not null,
  place integer not null,
  won integer not null check (won in (0, 1)),
  xp_awarded integer not null default 0,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  primary key (match_id, user_id)
);
create index match_players_user_idx on match_players (user_id, created_at desc);
create index match_players_created_idx on match_players (created_at);

create table xp_events (
  id integer primary key autoincrement,
  user_id text not null references users(id) on delete cascade,
  source text not null,
  source_id text not null,
  amount integer not null check (amount between 0 and 10000),
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  unique (user_id, source, source_id)
);
create index xp_events_created_idx on xp_events (created_at, user_id);

create table achievements (
  id text primary key,
  title text not null,
  description text not null,
  emoji text not null,
  xp integer not null default 0,
  sort integer not null default 0
);

create table user_achievements (
  user_id text not null references users(id) on delete cascade,
  achievement_id text not null references achievements(id) on delete cascade,
  unlocked_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  primary key (user_id, achievement_id)
);

create table friendships (
  requester_id text not null references users(id) on delete cascade,
  addressee_id text not null references users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  responded_at text,
  primary key (requester_id, addressee_id),
  check (requester_id <> addressee_id)
);
-- one relationship per unordered pair (Postgres least/greatest = SQLite scalar min/max)
create unique index friendships_pair_key on friendships (min(requester_id, addressee_id), max(requester_id, addressee_id));
create index friendships_addressee_idx on friendships (addressee_id);

create table blocks (
  blocker_id text not null references users(id) on delete cascade,
  blocked_id text not null references users(id) on delete cascade,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);

create table recent_players (
  user_id text not null references users(id) on delete cascade,
  other_id text not null references users(id) on delete cascade,
  last_played_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  game_id text,
  primary key (user_id, other_id),
  check (user_id <> other_id)
);

create table room_invites (
  id text primary key default (lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))), 2) || '-' || substr('89ab', 1 + (abs(random()) % 4), 1) || substr(lower(hex(randomblob(2))), 2) || '-' || lower(hex(randomblob(6)))),
  room_code text not null,
  from_user text not null references users(id) on delete cascade,
  to_user text not null references users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'expired')),
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  check (from_user <> to_user)
);
create index room_invites_to_idx on room_invites (to_user, status, created_at desc);
create unique index room_invites_pending_key on room_invites (room_code, from_user, to_user) where status = 'pending';

create table reports (
  id text primary key default (lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))), 2) || '-' || substr('89ab', 1 + (abs(random()) % 4), 1) || substr(lower(hex(randomblob(2))), 2) || '-' || lower(hex(randomblob(6)))),
  reporter_id text not null references users(id) on delete cascade,
  target_user_id text references users(id) on delete cascade,
  content_item_id text references content_items(id) on delete cascade,
  room_code text,
  reason text not null check (reason in ('abuse', 'cheating', 'spam', 'inappropriate', 'content', 'other')),
  details text not null default '' check (length(details) <= 1000),
  status text not null default 'open' check (status in ('open', 'resolved', 'dismissed')),
  resolution text,
  resolved_by text references users(id) on delete set null,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  resolved_at text,
  check (target_user_id is not null or content_item_id is not null)
);
create index reports_status_idx on reports (status, created_at desc);

create table platform_settings (
  key text primary key,
  value text not null check (json_valid(value)),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

create table audit_log (
  id integer primary key autoincrement,
  actor_id text references users(id) on delete set null,
  action text not null,
  target text,
  details text not null default '{}' check (json_valid(details)),
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
create index audit_log_created_idx on audit_log (created_at desc);

-- 002: file metadata (the bytes are in R2 under `key`)
create table files (
  key text primary key check (
    (key glob 'private/*' or key glob 'public/*')
    and (key glob '*.webp' or key glob '*.svg' or key glob '*.png' or key glob '*.jpg')
    and key not glob '*[^a-z0-9/.-]*'
  ),
  mime text not null,
  bytes integer not null check (bytes > 0 and bytes <= 8388608),
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- 004
create table seed_state (
  key text primary key,
  value integer not null,
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- 005
create table content_seen (
  user_id text not null references users(id) on delete cascade,
  content_id text not null references content_items(id) on delete cascade,
  seen_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  primary key (user_id, content_id)
);
create index content_seen_content_idx on content_seen (content_id);
create index content_seen_user_time_idx on content_seen (user_id, seen_at);

-- 006: KHABSA PLUS
create table plus_subscriptions (
  id text primary key default (lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))), 2) || '-' || substr('89ab', 1 + (abs(random()) % 4), 1) || substr(lower(hex(randomblob(2))), 2) || '-' || lower(hex(randomblob(6)))),
  user_id text not null references users(id) on delete cascade,
  plan text not null check (plan in ('weekly', 'monthly')),
  status text not null default 'pending' check (status in ('pending', 'active', 'canceled', 'payment_failed', 'expired')),
  auto_renew integer not null default 0 check (auto_renew in (0, 1)),
  recurring_id text,
  period_end text,
  canceled_at text,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
create index plus_subscriptions_user_idx on plus_subscriptions (user_id, created_at desc);
create unique index plus_subscriptions_recurring_key on plus_subscriptions (recurring_id) where recurring_id is not null;
create unique index plus_subscriptions_one_live on plus_subscriptions (user_id) where status = 'active';

create table plus_payments (
  id text primary key default (lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))), 2) || '-' || substr('89ab', 1 + (abs(random()) % 4), 1) || substr(lower(hex(randomblob(2))), 2) || '-' || lower(hex(randomblob(6)))),
  subscription_id text not null references plus_subscriptions(id) on delete cascade,
  user_id text not null references users(id) on delete cascade,
  kind text not null check (kind in ('initial', 'renewal')),
  invoice_id text unique,
  payment_id text,
  amount text not null check (cast(amount as real) >= 0),
  currency text not null,
  status text not null default 'pending' check (status in ('pending', 'paid', 'failed', 'canceled')),
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  paid_at text
);
create index plus_payments_user_idx on plus_payments (user_id, created_at desc);

create table plus_state (
  key text primary key,
  value text not null check (json_valid(value)),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
