create table public.classroom_student_time (
  scope text not null check (scope in ('a:1','a:3','a:4','a:5')),
  student uuid not null,
  name text not null,
  day date not null,
  slots bit(6000) not null,
  primary key (scope, day, student)
);

alter table public.classroom_student_time enable row level security;
revoke all on public.classroom_student_time from public, anon, authenticated;
grant select, insert, update on public.classroom_student_time to service_role;

-- Fifteen-second slots are set once per student and class, including across tabs.
-- A Central-time day can be as long as 25 hours when daylight saving time ends.
create function public.record_classroom_student_time(p_scope text, p_student uuid, p_name text)
returns void language sql set search_path='' as $$
  with tick as (
    select statement_timestamp() as stamp,
      (statement_timestamp() at time zone 'America/Chicago')::date as local_day
  ), slot as (
    select local_day,
      floor(extract(epoch from stamp-(local_day::timestamp at time zone 'America/Chicago'))/15)::integer as slot_index
    from tick
  )
  insert into public.classroom_student_time as activity(scope, student, name, day, slots)
    select p_scope,p_student,left(p_name,80),local_day,set_bit(0::bit(6000),slot_index,1) from slot
  on conflict(scope,day,student) do update
    set slots=activity.slots | excluded.slots, name=excluded.name
    where (activity.slots & excluded.slots)<>excluded.slots or activity.name<>excluded.name;
$$;

create function public.classroom_semester_time(p_scope text,p_from date,p_through date,p_student uuid default null)
returns table(student uuid, seconds bigint, name text) language sql stable set search_path='' as $$
  select activity.student,15*sum(bit_count(activity.slots))::bigint, (array_agg(activity.name order by activity.day desc))[1]
  from public.classroom_student_time activity
  where activity.scope=p_scope and activity.day between p_from and p_through
    and (p_student is null or activity.student=p_student)
  group by activity.student;
$$;

revoke all on function public.record_classroom_student_time(text,uuid,text), public.classroom_semester_time(text,date,date,uuid) from public, anon, authenticated;
grant execute on function public.record_classroom_student_time(text,uuid,text), public.classroom_semester_time(text,date,date,uuid) to service_role;
