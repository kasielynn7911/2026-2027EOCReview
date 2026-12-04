create table public.biology_teacher (
  id boolean primary key default true check (id),
  name text not null default 'Ms. Warren',
  standards text not null default '',
  setup_hash text unique,
  setup_expires timestamptz
);
insert into public.biology_teacher (id) values (true);
create table public.biology_teacher_sessions (
  token_hash text primary key,
  expires_at timestamptz not null default (now() + interval '180 days')
);
create table public.biology_classes (
  id uuid primary key default gen_random_uuid(),
  name text not null unique
);
insert into public.biology_classes (name) values ('Biology');
create table public.biology_games (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  theme text not null,
  standards text not null default '',
  questions jsonb not null,
  class_id uuid references public.biology_classes(id),
  updated_at timestamptz not null default now()
);
create table public.biology_students (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.biology_classes(id),
  username text not null,
  password_hash text not null,
  salt text not null,
  unique (class_id, username)
);
create table public.biology_student_sessions (
  token_hash text primary key,
  student_id uuid not null references public.biology_students(id) on delete cascade,
  expires_at timestamptz not null default (now() + interval '45 days')
);
create table public.biology_answers (
  student_id uuid not null references public.biology_students(id) on delete cascade,
  game_id uuid not null references public.biology_games(id) on delete cascade,
  game_version timestamptz not null,
  question_index integer not null,
  choice integer not null,
  correct boolean not null,
  answered_at timestamptz not null default now(),
  primary key (student_id, game_id, game_version, question_index)
);
do $$
declare t text;
begin
  foreach t in array array['biology_teacher','biology_teacher_sessions','biology_classes','biology_games',
    'biology_students','biology_student_sessions','biology_answers'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to service_role', t);
  end loop;
end $$;
create function public.biology_redeem(p_setup_hash text, p_session_hash text)
returns boolean language plpgsql set search_path = '' as $$
begin
  update public.biology_teacher set setup_hash = null, setup_expires = null
    where id and setup_hash = p_setup_hash and setup_expires > now();
  if not found then return false; end if;
  insert into public.biology_teacher_sessions (token_hash) values (p_session_hash);
  return true;
end $$;
revoke all on function public.biology_redeem(text,text) from public, anon, authenticated;
grant execute on function public.biology_redeem(text,text) to service_role;
