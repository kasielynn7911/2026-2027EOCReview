create table public.classroom_hall_pass_settings (
  scope text primary key,
  enabled boolean not null default false,
  delegate boolean not null default false,
  starts time not null,
  ends time not null check (ends > starts),
  first_minutes integer not null check (first_minutes between 0 and 60),
  last_minutes integer not null check (last_minutes between 0 and 60),
  daily_limit integer not null check (daily_limit between 1 and 20),
  weekly_limit integer not null check (weekly_limit between 1 and 50),
  overdue_minutes integer not null check (overdue_minutes between 1 and 60),
  capacity integer not null check (capacity between 1 and 10),
  remind boolean not null,
  destinations text[] not null check (cardinality(destinations)>0 and destinations <@ array['Bathroom','Office','Water']),
  check (ends-starts > make_interval(mins=>first_minutes+last_minutes))
);

create table public.classroom_hall_pass_visits (
  id uuid primary key default gen_random_uuid(),
  scope text not null references public.classroom_hall_pass_settings(scope),
  student uuid not null,
  name text not null,
  destination text not null check (destination in ('Bathroom','Office','Water')),
  status text not null default 'waiting' check (status in ('waiting','out','returned','canceled')),
  requested_at timestamptz not null default now(),
  left_at timestamptz,
  returned_at timestamptz
);
create unique index classroom_hall_pass_open_visit on public.classroom_hall_pass_visits(scope,student)
  where status in ('waiting','out');
create index classroom_hall_pass_visits_by_scope on public.classroom_hall_pass_visits(scope,requested_at desc);
create index classroom_hall_pass_visits_by_student on public.classroom_hall_pass_visits(scope,student,left_at desc);

create table public.classroom_hall_pass_push_keys (
  id boolean primary key default true check (id),
  public_key text not null,
  private_key text not null
);
create table public.classroom_hall_pass_push_subscriptions (
  scope text not null references public.classroom_hall_pass_settings(scope),
  teacher_hash text not null,
  endpoint text not null,
  subscription jsonb not null,
  expires_at timestamptz not null,
  primary key (scope,endpoint)
);

alter table public.classroom_hall_pass_settings enable row level security;
alter table public.classroom_hall_pass_visits enable row level security;
alter table public.classroom_hall_pass_push_keys enable row level security;
alter table public.classroom_hall_pass_push_subscriptions enable row level security;
revoke all on public.classroom_hall_pass_settings,public.classroom_hall_pass_visits,
  public.classroom_hall_pass_push_keys,public.classroom_hall_pass_push_subscriptions from public,anon,authenticated;
grant select,insert,update,delete on public.classroom_hall_pass_settings,public.classroom_hall_pass_visits,
  public.classroom_hall_pass_push_keys,public.classroom_hall_pass_push_subscriptions to service_role;

create function public.classroom_hall_pass_change(
  p_scope text,p_action text,p_student uuid,p_name text,p_visit uuid,p_destination text
) returns jsonb
language plpgsql security invoker set search_path = ''
as $$
declare
  config public.classroom_hall_pass_settings%rowtype;
  visit public.classroom_hall_pass_visits%rowtype;
  moment timestamptz;
  classroom_now timestamp;
  day_start timestamptz;
  week_start timestamptz;
  daily_count bigint;
  weekly_count bigint;
  active_count bigint;
begin
  -- One lock per class keeps approvals, per-student limits, and capacity consistent.
  select * into config from public.classroom_hall_pass_settings where scope=p_scope for update;
  if not found then return jsonb_build_object('error','Hall Pass is not set up for this class yet.'); end if;
  moment:=clock_timestamp();
  classroom_now:=moment at time zone 'America/Chicago';
  day_start:=date_trunc('day',classroom_now) at time zone 'America/Chicago';
  week_start:=date_trunc('week',classroom_now) at time zone 'America/Chicago';

  -- Expire unapproved requests from earlier class days.
  update public.classroom_hall_pass_visits set status='canceled'
    where scope=p_scope and status='waiting' and requested_at<day_start;

  if p_action='request' then
    select * into visit from public.classroom_hall_pass_visits
      where scope=p_scope and student=p_student and status in ('waiting','out');
    if found then return jsonb_build_object('changed',false); end if;
    if not config.enabled then return jsonb_build_object('error','Hall Pass is off for this class.'); end if;
    if p_destination is null or not p_destination=any(config.destinations) then
      return jsonb_build_object('error','Choose a destination offered by your teacher.');
    end if;
  else
    select * into visit from public.classroom_hall_pass_visits where id=p_visit and scope=p_scope
      and (p_student is null or student=p_student);
    if not found then return jsonb_build_object('error','This pass is no longer active.'); end if;
    if p_action='return' and visit.status='out' then
      update public.classroom_hall_pass_visits set status='returned',returned_at=moment where id=visit.id;
      return jsonb_build_object('changed',true);
    elsif p_action='cancel' and visit.status='waiting' then
      update public.classroom_hall_pass_visits set status='canceled' where id=visit.id;
      return jsonb_build_object('changed',true);
    elsif p_action='approve' and p_student is null and visit.status='waiting' then
      if not config.enabled then return jsonb_build_object('error','Enable Hall Pass for this class first.'); end if;
      if visit.destination<>all(config.destinations) then
        return jsonb_build_object('error','That destination is disabled. Remove the request and ask the student to choose again.');
      end if;
      if extract(isodow from classroom_now)>5 or
        classroom_now::time < config.starts + make_interval(mins=>config.first_minutes) or
        classroom_now::time >= config.ends - make_interval(mins=>config.last_minutes) then
        return jsonb_build_object('error','The bell restriction is active. The request stays on the waitlist.');
      end if;
      select count(*) into active_count from public.classroom_hall_pass_visits where scope=p_scope and status='out';
      if active_count>=config.capacity then return jsonb_build_object('error','The maximum number of students are already out.'); end if;
    else
      return jsonb_build_object('error','This pass has already changed. Refresh the list and try again.');
    end if;
  end if;

  select count(*) filter (where left_at>=day_start), count(*) into daily_count,weekly_count
    from public.classroom_hall_pass_visits where scope=p_scope and student=coalesce(p_student,visit.student)
    and left_at>=week_start;
  if daily_count>=config.daily_limit then return jsonb_build_object('error','The daily pass limit has been reached.'); end if;
  if weekly_count>=config.weekly_limit then return jsonb_build_object('error','The weekly pass limit has been reached.'); end if;
  if p_action='request' then
    insert into public.classroom_hall_pass_visits(scope,student,name,destination,requested_at)
      values (p_scope,p_student,p_name,p_destination,moment);
  else
    update public.classroom_hall_pass_visits set status='out',left_at=moment where id=visit.id;
  end if;
  return jsonb_build_object('changed',true);
end;
$$;
revoke all on function public.classroom_hall_pass_change(text,text,uuid,text,uuid,text) from public,anon,authenticated;
grant execute on function public.classroom_hall_pass_change(text,text,uuid,text,uuid,text) to service_role;
