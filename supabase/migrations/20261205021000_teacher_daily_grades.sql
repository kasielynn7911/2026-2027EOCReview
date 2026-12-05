create table public.teacher_daily_grades (
  scope text not null check (scope ~ '^a:[1345]$' or scope ~ '^b:[0-9a-f-]{36}$'),
  student uuid not null,
  day date not null,
  category text not null check (category in ('bellwork','homework')),
  percent numeric(5,2) not null check (percent between 0 and 100),
  primary key (scope, student, day, category)
);

alter table public.teacher_daily_grades enable row level security;
revoke all on public.teacher_daily_grades from public, anon, authenticated;
grant select, insert, update, delete on public.teacher_daily_grades to service_role;
create index teacher_daily_grades_scope_day on public.teacher_daily_grades (scope, day);

create or replace function public.teacher_class_grade_records(p_scope text, p_from date, p_to date)
returns jsonb language sql stable set search_path='' as $$
with bounds as (
  select p_from::timestamp at time zone 'America/Chicago' as start_at,
    (p_to+1)::timestamp at time zone 'America/Chicago' as end_at,
    case when p_scope ~ '^a:[1345]$' then right(p_scope,1)::integer end as block
  where p_to>=p_from and p_to-p_from<=6
), registry as (
  select a.id,a.first_name as name,a.username
    from public.tomcat_student_accounts a cross join bounds b where a.block=b.block
  union all
  select a.id,a.username,a.username from public.biology_students a where p_scope='b:'||a.class_id
), worksheet as (
  select distinct on (s.student_code,s.review_day,(coalesce(s.submitted_at,s.received_at) at time zone 'America/Chicago')::date)
    w.first_name,s.review_day,s.score,s.total,coalesce(s.submitted_at,s.received_at) as when_at
  from public.tomcat_eoc_submissions s cross join bounds b
  join public.tomcat_eoc_sessions w on w.student_code=s.student_code and w.review_day=s.review_day and w.block=s.block
  where s.block=b.block and s.total>0 and s.score>=0 and coalesce(s.submitted_at,s.received_at)>=b.start_at
    and coalesce(s.submitted_at,s.received_at)<b.end_at
  order by s.student_code,s.review_day,(coalesce(s.submitted_at,s.received_at) at time zone 'America/Chicago')::date,s.received_at desc
), game_names(activity, game) as (
  values ('Formula Forge','formulas'),('Snowcourt Shootout','court'),('Operation Whiteout','rescue'),
    ('Algebra Checkmate','chess'),('Skyline Obby','obby'),('Roller Coaster Engineer','coaster'),('Capture the Flag','flag'),
    ('Escape Room','escape'),('Pit Stop Rally','rally'),('Case Closed','case'),('Battleship Review','battleship'),
    ('Vault Breakers','vault'),('Operation: Patient Ready','patient')
), activity_rows as (
  select null::uuid as student,first_name as name,when_at,'classwork' as category,
    'worksheet-'||review_day as activity,score::integer as earned,total::integer as possible from worksheet
  union all
  select a.player,p.name,a.created_at,
    case when (a.game='lock-in' and a.attempt not like 'campaign:%') or a.game='facts' then 'classwork' else 'participation' end,
    a.game,case when a.correct then 1 else 0 end,case when a.correct is null then 0 else 1 end
    from public.classroom_game_answers a join public.classroom_game_players p using(scope,game,player)
    cross join bounds b where a.scope=p_scope and a.created_at>=b.start_at and a.created_at<b.end_at
    and (a.game<>'races' or a.attempt like 'campaign:%')
    and (a.game='facts' or (a.game='lock-in' and a.attempt not like 'campaign:%')
      or coalesce(nullif(btrim(a.response),''),nullif(btrim(a.explanation),'')) is not null)
    and ((a.game<>'lock-in' or a.attempt like 'campaign:%') or a.correct is not null)
  union all
  select null::uuid,s.first_name,e.recorded_at,'participation',g.game,0,0
    from public.tomcat_review_events e join public.tomcat_review_sessions s on s.id=e.session_id
    join game_names g on g.activity=e.activity cross join bounds b
    where s.block=b.block and e.recorded_at>=b.start_at and e.recorded_at<b.end_at
      and nullif(btrim(e.response),'') is not null
  union all
  select null::uuid,p.first_name,a.answered_at,case when r.timed then 'classwork' else 'participation' end,
    'races',case when a.correct then 1 else 0 end,case when a.correct is null then 0 else 1 end
    from public.tomcat_race_attempts a join public.tomcat_race_players p on p.id=a.player_id
    join public.tomcat_race_rooms r on r.code=p.room_code cross join bounds b
    where (r.block=b.block or (b.block=5 and r.block=0)) and a.answered_at>=b.start_at and a.answered_at<b.end_at
    and (not r.timed or a.correct is not null)
    and (r.timed or coalesce(nullif(btrim(a.choice::text),''),nullif(btrim(a.work::text),'')) is not null)
  union all
  select s.id,s.username,a.answered_at,'participation','custom:'||a.game_id,0,0
    from public.biology_answers a join public.biology_students s on s.id=a.student_id cross join bounds b
    where p_scope='b:'||s.class_id and a.answered_at>=b.start_at and a.answered_at<b.end_at
), daily as (
  select r.student,r.name,(r.when_at at time zone 'America/Chicago')::date as day,r.category,r.activity,
    case when r.category='participation' then 1 else sum(r.earned) end as earned,
    case when r.category='participation' then null else sum(r.possible) end as possible
  from activity_rows r where nullif(btrim(r.name),'') is not null
  group by r.student,r.name,(r.when_at at time zone 'America/Chicago')::date,r.category,r.activity
), test_rooms as (
  select distinct r.id
  from public.tomcat_assessment_rooms r join public.tomcat_assessment_attempts a on a.room_id=r.id
  cross join bounds b where r.block=b.block and a.submitted_at>=b.start_at and a.submitted_at<b.end_at
)
select jsonb_build_object(
  'roster',coalesce((select jsonb_agg(to_jsonb(r)) from registry r),'[]'::jsonb),
  'records',coalesce((select jsonb_agg(to_jsonb(d)) from daily d),'[]'::jsonb),
  'tests',coalesce((select jsonb_agg(t.id) from test_rooms t),'[]'::jsonb)
);
$$;
revoke all on function public.teacher_class_grade_records(text,date,date) from public,anon,authenticated;
grant execute on function public.teacher_class_grade_records(text,date,date) to service_role;
