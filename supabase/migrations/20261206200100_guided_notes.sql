create table public.classroom_guided_notes (
  scope text not null,
  day date not null,
  title text not null,
  prompt text not null,
  asset jsonb,
  primary key(scope,day)
);
alter table public.classroom_guided_notes enable row level security;
revoke all on public.classroom_guided_notes from public,anon,authenticated;
grant select,insert,update,delete on public.classroom_guided_notes to service_role;
