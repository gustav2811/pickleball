-- Run this once in Supabase: SQL Editor -> New query -> paste -> Run

create table if not exists tournament (
  id int primary key default 1 check (id = 1),
  phase text not null default 'lobby' check (phase in ('lobby', 'playing', 'finished')),
  current_round int not null default 0,
  total_rounds int not null default 6,
  courts int not null default 6,
  round_started_at timestamptz
);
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

-- The app only talks to the DB from server routes using the service role key,
-- so lock the tables down for the public anon key.
alter table tournament enable row level security;
alter table players enable row level security;
alter table matches enable row level security;
