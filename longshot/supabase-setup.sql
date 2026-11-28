-- Long Shot leaderboards and leagues.
-- Paste this whole file into Supabase: SQL Editor -> New query -> Run.

create table if not exists public.players (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 2 and 16),
  created_at timestamptz not null default now()
);

create table if not exists public.leagues (
  code text primary key check (code ~ '^[A-Z0-9]{6}$'),
  name text not null check (char_length(name) between 2 and 24),
  owner uuid not null references public.players(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.league_members (
  league_code text not null references public.leagues(code) on delete cascade,
  player_id uuid not null references public.players(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (league_code, player_id)
);

create table if not exists public.scores (
  player_id uuid not null references public.players(id) on delete cascade,
  day int not null check (day >= 0),
  sport text not null check (sport in ('football','basketball','hockey','baseball','soccer','mixed')),
  total int not null check (total between 0 and 1000),
  picks jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  primary key (player_id, day, sport)
);
create index if not exists scores_day_sport on public.scores (day, sport, total desc);

alter table public.players enable row level security;
alter table public.leagues enable row level security;
alter table public.league_members enable row level security;
alter table public.scores enable row level security;

-- Everyone can read boards. Each guest can only write their own rows.
create policy "read players" on public.players for select using (true);
create policy "insert own player" on public.players for insert with check (id = auth.uid());
create policy "rename own player" on public.players for update using (id = auth.uid()) with check (id = auth.uid());

create policy "read leagues" on public.leagues for select using (true);
create policy "create league" on public.leagues for insert with check (owner = auth.uid());

create policy "read members" on public.league_members for select using (true);
create policy "join league" on public.league_members for insert with check (player_id = auth.uid());
create policy "leave league" on public.league_members for delete using (player_id = auth.uid());

create policy "read scores" on public.scores for select using (true);
create policy "post own score once" on public.scores for insert with check (player_id = auth.uid());
