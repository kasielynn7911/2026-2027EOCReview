create table public.teacher_tct_matches (
  tct_student uuid primary key,
  regular_scope text not null check (regular_scope in ('a:1','a:3','a:4')),
  regular_student uuid not null,
  unique(regular_scope,regular_student)
);
alter table public.teacher_tct_matches enable row level security;
revoke all on public.teacher_tct_matches from public,anon,authenticated;
grant select,insert,update,delete on public.teacher_tct_matches to service_role;

create function public.teacher_tct_evidence(p_from date,p_to date)
returns jsonb language sql stable set search_path='' as $$
with bounds as (
  select p_from::timestamp at time zone 'America/Chicago' as starts,
         (p_to+1)::timestamp at time zone 'America/Chicago' as ends
  where p_to>=p_from and p_to-p_from<=13
), game as (
  select a.attempt::text as ref,p.name,a.player as student,a.game as activity,a.standard,a.correct,a.created_at as at
  from public.classroom_game_answers a join public.classroom_game_players p using(scope,game,player)
  cross join bounds b where a.scope='a:5' and a.created_at>=b.starts and a.created_at<b.ends
    and a.attempt not like 'campaign:%' and a.game<>'races'
), reviewed as (
  select distinct on (e.event_id) e.event_id::text ref,s.first_name as name,null::uuid as student,e.activity,e.standard,e.correct,e.recorded_at as at
  from public.tomcat_review_events e join public.tomcat_review_sessions s on s.id=e.session_id
  cross join bounds b where s.block=5 and e.recorded_at>=b.starts and e.recorded_at<b.ends
  order by e.event_id,e.recorded_at desc
), scored as (
  select coalesce(g.name,e.name) name,g.student,e.activity,coalesce(nullif(e.standard,''),g.standard) standard,
    coalesce(e.correct,g.correct) correct,e.at
  from reviewed e left join game g using(ref)
  union all
  select g.name,g.student,g.activity,g.standard,g.correct,g.at from game g
    where not exists(select 1 from reviewed e where e.ref=g.ref)
  union all
  select p.first_name,null::uuid,'Formula Race',null::text,a.correct,a.answered_at
  from public.tomcat_race_attempts a join public.tomcat_race_players p on p.id=a.player_id
  join public.tomcat_race_rooms r on r.code=p.room_code cross join bounds b
  where r.block in (0,5) and a.answered_at>=b.starts and a.answered_at<b.ends
), grouped as (
  select name,student,activity,standard,(at at time zone 'America/Chicago')::date as day,
    count(*)::integer as work, count(correct)::integer as possible,
    count(*) filter(where correct)::integer as earned
  from scored where nullif(btrim(name),'') is not null group by 1,2,3,4,5
)
select coalesce(jsonb_agg(to_jsonb(grouped)),'[]'::jsonb) from grouped;
$$;
revoke all on function public.teacher_tct_evidence(date,date) from public,anon,authenticated;
grant execute on function public.teacher_tct_evidence(date,date) to service_role;
