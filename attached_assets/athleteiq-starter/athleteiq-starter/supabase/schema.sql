-- AthleteIQ starter schema for Supabase
-- Run this in Supabase SQL Editor after creating a project.

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  role text check (role in ('athlete','parent','coach','admin')) default 'athlete',
  created_at timestamptz default now()
);

create table if not exists public.athletes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references auth.users(id) on delete cascade not null,
  name text not null,
  school text,
  age int,
  position text,
  grad_class text,
  state text,
  verified boolean default false,
  avatar_url text,
  created_at timestamptz default now()
);

create table if not exists public.athlete_sessions (
  id uuid primary key default gen_random_uuid(),
  athlete_id uuid references public.athletes(id) on delete cascade not null,
  test_date date not null,
  notes text,
  verification_status text check (verification_status in ('unverified','pending','verified','rejected')) default 'unverified',
  proof_url text,
  created_at timestamptz default now()
);

create table if not exists public.session_metrics (
  id uuid primary key default gen_random_uuid(),
  session_id uuid references public.athlete_sessions(id) on delete cascade not null,
  metric_key text not null,
  metric_value numeric not null,
  unit text,
  created_at timestamptz default now(),
  unique(session_id, metric_key)
);

create table if not exists public.coach_athletes (
  coach_id uuid references auth.users(id) on delete cascade not null,
  athlete_id uuid references public.athletes(id) on delete cascade not null,
  created_at timestamptz default now(),
  primary key (coach_id, athlete_id)
);

alter table public.profiles enable row level security;
alter table public.athletes enable row level security;
alter table public.athlete_sessions enable row level security;
alter table public.session_metrics enable row level security;
alter table public.coach_athletes enable row level security;

create policy "Users read own profile" on public.profiles for select using (auth.uid() = id);
create policy "Users update own profile" on public.profiles for update using (auth.uid() = id);
create policy "Users insert own profile" on public.profiles for insert with check (auth.uid() = id);

create policy "Owners manage athletes" on public.athletes for all using (auth.uid() = owner_id) with check (auth.uid() = owner_id);
create policy "Coaches read assigned athletes" on public.athletes for select using (exists (select 1 from public.coach_athletes ca where ca.athlete_id = athletes.id and ca.coach_id = auth.uid()));

create policy "Owners manage sessions" on public.athlete_sessions for all using (exists (select 1 from public.athletes a where a.id = athlete_sessions.athlete_id and a.owner_id = auth.uid())) with check (exists (select 1 from public.athletes a where a.id = athlete_sessions.athlete_id and a.owner_id = auth.uid()));
create policy "Owners manage metrics" on public.session_metrics for all using (exists (select 1 from public.athlete_sessions s join public.athletes a on a.id = s.athlete_id where s.id = session_metrics.session_id and a.owner_id = auth.uid())) with check (exists (select 1 from public.athlete_sessions s join public.athletes a on a.id = s.athlete_id where s.id = session_metrics.session_id and a.owner_id = auth.uid()));
