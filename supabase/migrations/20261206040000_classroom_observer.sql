create table public.classroom_observer_links (
  id uuid primary key default gen_random_uuid(),
  key_hash text not null unique check (key_hash ~ '^[a-f0-9]{64}$'),
  label text not null check (char_length(label) between 1 and 80),
  blocks smallint[] not null check (cardinality(blocks) between 1 and 4 and blocks <@ array[1,3,4,5]::smallint[]),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.classroom_observer_links enable row level security;
revoke all on public.classroom_observer_links from public,anon,authenticated;
grant select,insert,update on public.classroom_observer_links to service_role;

create function public.classroom_observer_report(p_hash text) returns jsonb
language sql stable set search_path='' as $$
with link as (
  select blocks,expires_at from public.classroom_observer_links
  where key_hash=p_hash and expires_at>now() and revoked_at is null
), window_days as (
  select (now() at time zone 'America/Chicago')::date as today
), classes as (
  select b as block,'a:'||b as scope,today,((today-6)::timestamp at time zone 'America/Chicago') as start_at
  from link cross join lateral unnest(link.blocks) b cross join window_days
), report as (
  select c.block,
    (select count(*) from public.classroom_game_answers g
       where g.scope=c.scope and g.created_at>=c.start_at and g.correct is not null) as game_answers,
    (select count(*) from public.tomcat_eoc_submissions w
       where w.block=c.block and coalesce(w.submitted_at,w.received_at)>=c.start_at) as worksheets,
    (select count(*) from public.tomcat_assessment_attempts a
       join public.tomcat_assessment_rooms r on r.id=a.room_id
       where r.block=c.block and a.submitted_at>=c.start_at) as tests,
    coalesce((select jsonb_agg(row_to_json(d) order by d.day desc,d.kind)
      from (
        select a.day,a.title,a.kind,a.standard,count(r.submitted_at) as submissions
        from public.classroom_daily_checks a
        left join public.classroom_daily_responses r on r.activity=a.id
        where a.scope=c.scope and a.day between c.today-6 and c.today and a.archived_at is null
        group by a.id
      ) d),'[]'::jsonb) as daily_activities
  from classes c
)
select jsonb_build_object(
  'expiresAt', link.expires_at, 'asOf', now(), 'fromDay', window_days.today-6, 'throughDay', window_days.today,
  'classes', coalesce((select jsonb_agg(row_to_json(report) order by block) from report),'[]'::jsonb)
) from link cross join window_days;
$$;
revoke all on function public.classroom_observer_report(text) from public,anon,authenticated;
grant execute on function public.classroom_observer_report(text) to service_role;
