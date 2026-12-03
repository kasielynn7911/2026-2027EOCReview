create table public.tomcat_teacher_profiles (
  workspace text primary key,
  display_name text not null
);
create table public.tomcat_teacher_games (
  id uuid primary key default gen_random_uuid(),
  workspace text not null,
  block smallint check (block in (1,3,4,5)),
  title text not null,
  theme text not null,
  questions jsonb not null,
  updated_at timestamptz not null default now()
);
create index tomcat_teacher_games_workspace on public.tomcat_teacher_games(workspace);
create index tomcat_teacher_games_block on public.tomcat_teacher_games(block) where block is not null;
alter table public.tomcat_teacher_profiles enable row level security;
alter table public.tomcat_teacher_games enable row level security;
revoke all on public.tomcat_teacher_profiles,public.tomcat_teacher_games from anon,authenticated;
