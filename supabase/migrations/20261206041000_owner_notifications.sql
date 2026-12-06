create extension if not exists pg_net;

create table public.owner_notification_devices (
  endpoint text primary key,
  subscription jsonb not null,
  enabled boolean not null default true,
  topics text[] not null check (topics <@ array['hall_wait','hall_overdue','student_message','bellwork','exit_ticket','video','test','worksheet','administrator']),
  enabled_at timestamptz not null default now()
);

create table public.owner_notification_events (
  topic text not null,
  event_key text not null,
  created_at timestamptz not null default now(),
  dispatched_at timestamptz,
  primary key(topic,event_key)
);
create index owner_notification_pending on public.owner_notification_events(created_at) where dispatched_at is null;
alter table public.owner_notification_devices enable row level security;
alter table public.owner_notification_events enable row level security;
revoke all on public.owner_notification_devices,public.owner_notification_events from public,anon,authenticated;
grant select,insert,update,delete on public.owner_notification_devices to service_role;

create table public.owner_notification_dispatch_config (
  id boolean primary key check (id),
  secret_hash text not null check (secret_hash ~ '^[a-f0-9]{64}$')
);
alter table public.owner_notification_dispatch_config enable row level security;
revoke all on public.owner_notification_dispatch_config from public,anon,authenticated;
grant select on public.owner_notification_dispatch_config to service_role;

alter table public.classroom_observer_links add column first_viewed_at timestamptz;

create function public.owner_notify_event() returns trigger language plpgsql security definer set search_path='' as $$
declare
  topic_name text;
  event_id text;
  activity public.classroom_daily_checks%rowtype;
  message jsonb;
begin
  case tg_table_name
    when 'classroom_hall_pass_visits' then
      if new.scope ~ '^a:[1345]$' and new.status='waiting' then
        topic_name:='hall_wait'; event_id:=new.id::text;
      end if;
    when 'classroom_daily_responses' then
      if old.submitted_at is null and new.submitted_at is not null then
        select * into activity from public.classroom_daily_checks where id=new.activity;
        if activity.scope ~ '^a:[1345]$' then
          topic_name:=replace(activity.kind,'-','_');event_id:=new.activity||':'||new.student;
        end if;
      end if;
    when 'tomcat_assessment_attempts' then
      if old.submitted_at is null and new.submitted_at is not null and exists(
        select 1 from public.tomcat_assessment_rooms where id=new.room_id and block in (1,3,4,5)
      ) then topic_name:='test';event_id:=new.id::text;end if;
    when 'tomcat_eoc_submissions' then
      if new.block in (1,3,4,5) then topic_name:='worksheet';event_id:=new.submission_id::text;end if;
    when 'tomcat_class_help' then
      message:=new.messages->-1;
      if new.block in (1,3,4,5) and message->>'kind'='student' then
        if tg_op='INSERT' or new.messages is distinct from old.messages then
          topic_name:='student_message';event_id:=new.id||':'||new.version;
        end if;
      end if;
    when 'classroom_observer_links' then
      if old.first_viewed_at is null and new.first_viewed_at is not null then
        topic_name:='administrator';event_id:=new.id::text;
      end if;
    else null;
  end case;
  if topic_name is not null then
    insert into public.owner_notification_events(topic,event_key) values(topic_name,event_id) on conflict do nothing;
  end if;
  return new;
end $$;
revoke all on function public.owner_notify_event() from public,anon,authenticated;

create trigger owner_notify_hall_wait after insert on public.classroom_hall_pass_visits for each row execute function public.owner_notify_event();
create trigger owner_notify_daily after update of submitted_at on public.classroom_daily_responses for each row execute function public.owner_notify_event();
create trigger owner_notify_assessment after update of submitted_at on public.tomcat_assessment_attempts for each row execute function public.owner_notify_event();
create trigger owner_notify_worksheet after insert on public.tomcat_eoc_submissions for each row execute function public.owner_notify_event();
create trigger owner_notify_student_help after insert or update of messages on public.tomcat_class_help for each row execute function public.owner_notify_event();
create trigger owner_notify_observer after update of first_viewed_at on public.classroom_observer_links for each row execute function public.owner_notify_event();

create function public.owner_notification_batches() returns jsonb language plpgsql security definer set search_path='' as $$
declare payload jsonb;
begin
  insert into public.owner_notification_events(topic,event_key)
    select 'hall_overdue',v.id::text
    from public.classroom_hall_pass_visits v
    join public.classroom_hall_pass_settings s using(scope)
    where v.scope ~ '^a:[1345]$' and s.enabled and v.status='out'
      and v.left_at>=now()-interval '6 hours' and v.left_at+s.overdue_minutes*interval '1 minute'<=now()
    on conflict do nothing;
  delete from public.owner_notification_events where created_at<now()-interval '7 days';

  with claimed as (
    update public.owner_notification_events
      set dispatched_at=now() where dispatched_at is null and created_at>=now()-interval '10 minutes'
      returning topic,created_at
  ), grouped as (
    select d.endpoint,c.topic,count(*) as hits
    from public.owner_notification_devices d
    join claimed c on c.topic=any(d.topics) and c.created_at>=d.enabled_at
    where d.enabled group by d.endpoint,c.topic
  )
  select coalesce(jsonb_agg(jsonb_build_object('endpoint',d.endpoint,'subscription',d.subscription,'topics',
      (select jsonb_object_agg(g.topic,g.hits) from grouped g where g.endpoint=d.endpoint))),'[]'::jsonb)
    into payload from public.owner_notification_devices d
    where d.enabled and exists(select from grouped g where g.endpoint=d.endpoint);
  return payload;
end $$;
revoke all on function public.owner_notification_batches() from public,anon,authenticated;
grant execute on function public.owner_notification_batches() to service_role;

select cron.schedule('owner-notification-dispatch','* * * * *',$job$
  select net.http_post(
    url:='https://iqwrrqptdvzthshrqasa.supabase.co/functions/v1/classroom-hall-pass',
    headers:=jsonb_build_object('Content-Type','application/json','x-notification-dispatch',decrypted_secret),
    body:='{"action":"notify_dispatch"}'::jsonb
  )
  from vault.decrypted_secrets where name='classroom_owner_notification_dispatch';
$job$);
