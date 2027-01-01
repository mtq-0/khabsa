-- Cloudflare edition: every room lives in its own Durable Object (worker/roomDO.ts). The DO writes a small summary of
-- its room here (name, game, players, phase, host, members) so the Worker can list public rooms, find a quick-play
-- room and count live players without waking every room. The full room snapshot stays in the DO's own storage.
alter table rooms add column summary text not null default '{}' check (json_valid(summary));
create index rooms_open_public_idx on rooms (status, visibility);

-- Who has the app open: written by each player's UserDO (worker/userDO.ts) while a tab is connected, refreshed every
-- minute; "online" = a row whose `until` is in the future.
create table presence (
  user_id text primary key references users(id) on delete cascade,
  until text not null
);
