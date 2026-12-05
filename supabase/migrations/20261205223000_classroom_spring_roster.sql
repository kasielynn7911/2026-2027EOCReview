create table public.classroom_spring_roster (
  start_on date not null,
  scope text not null check (scope in ('a:1', 'a:3', 'a:4', 'a:5')),
  position smallint not null check (position > 0),
  name text not null check (char_length(name) between 1 and 40),
  primary key (start_on, scope, position)
);

alter table public.classroom_spring_roster enable row level security;
revoke all on public.classroom_spring_roster from public, anon, authenticated;
grant select, insert, update on public.classroom_spring_roster to service_role;
