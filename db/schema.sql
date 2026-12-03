-- Run this once against your Neon database (Neon console -> SQL Editor).

create table if not exists tournament (
  id int primary key default 1 check (id = 1),
  phase text not null default 'lobby' check (phase in ('lobby', 'playing', 'finished')),
  current_round int not null default 0,
  total_rounds int not null default 6,
  courts int not null default 6,
  round_started_at timestamptz
);
-- comma-separated court labels in order (e.g. '21,22,23'); empty = plain 1..N
alter table tournament add column if not exists court_names text not null default '';
-- 'pickleball' (timed rounds, drawn one at a time) or 'padel' (fixed schedule, 24 points per match, no timer)
alter table tournament add column if not exists format text not null default 'pickleball';
insert into tournament (id) values (1) on conflict do nothing;

create table if not exists players (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  avatar text not null,
  partner_id uuid references players(id) on delete set null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists matches (
  id uuid primary key default gen_random_uuid(),
  round int not null,
  court int not null,
  a1 uuid references players(id) on delete set null,
  a2 uuid references players(id) on delete set null,
  b1 uuid references players(id) on delete set null,
  b2 uuid references players(id) on delete set null,
  is_fun boolean not null default false,
  score_a int,
  score_b int,
  status text not null default 'open' check (status in ('open', 'proposed', 'confirmed')),
  submitted_by uuid,
  unique (round, court)
);
