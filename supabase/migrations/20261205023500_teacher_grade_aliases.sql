create table public.teacher_grade_aliases (
  block integer not null check (block in (1,3,4,5)),
  alias text not null check (alias = lower(btrim(alias)) and char_length(alias) between 1 and 80),
  student uuid not null references public.tomcat_student_accounts(id) on delete cascade,
  primary key (block, alias)
);

alter table public.teacher_grade_aliases enable row level security;
revoke all on public.teacher_grade_aliases from public, anon, authenticated;
grant select, insert, update, delete on public.teacher_grade_aliases to service_role;
