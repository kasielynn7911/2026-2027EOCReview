create table public.quick_challenge_rounds (
  id uuid primary key default gen_random_uuid(),
  scope text not null check (scope in ('a:1','a:3','a:4','a:5')),
  question text not null check (char_length(question) between 1 and 1600),
  choices text[] not null check (cardinality(choices)=4),
  answer smallint not null check (answer between 0 and 3),
  seconds smallint not null check (seconds between 10 and 59),
  phase text not null default 'waiting' check (phase in ('waiting','live','reveal')),
  starts_at timestamptz,
  deadline timestamptz,
  created_at timestamptz not null default now()
);
create index quick_challenge_scope on public.quick_challenge_rounds(scope,created_at desc);
create table public.quick_challenge_players (
  round_id uuid not null references public.quick_challenge_rounds(id),
  student uuid not null,
  name text not null,
  choice smallint check (choice between 0 and 3),
  locked_at timestamptz,
  primary key(round_id,student)
);
alter table public.quick_challenge_rounds enable row level security;
alter table public.quick_challenge_players enable row level security;
revoke all on public.quick_challenge_rounds,public.quick_challenge_players from public,anon,authenticated;
grant select,insert,update on public.quick_challenge_rounds,public.quick_challenge_players to service_role;

create function public.quick_challenge(p_scope text,p_action text,p_student uuid,p_name text,p_round uuid,p_data jsonb)
returns jsonb language plpgsql set search_path='' as $$
declare
  current_round public.quick_challenge_rounds%rowtype;
  entrant public.quick_challenge_players%rowtype;
  teacher boolean:=p_student is null;
  count_joined integer;
  count_locked integer;
  changed integer;
  moment timestamptz;
  phase text;
  standings jsonb:='[]'::jsonb;
  distribution jsonb:='[]'::jsonb;
  personal_rank integer;
begin
  if p_scope not in ('a:1','a:3','a:4','a:5') then return jsonb_build_object('error','Choose a class.'); end if;
  moment:=clock_timestamp();
  -- Polling is read-only. The server derives the reveal from the deadline even if the teacher closes the dashboard.
  if p_action<>'status' then perform pg_advisory_xact_lock(hashtextextended('quick-challenge:'||p_scope,0)); end if;
  select * into current_round from public.quick_challenge_rounds
    where scope=p_scope order by created_at desc,id desc limit 1;

  if teacher and p_action='post' then
    if current_round.phase='waiting' or (current_round.phase='live' and current_round.deadline>moment) then
      return jsonb_build_object('error','Finish the current round before posting a new question.');
    end if;
    insert into public.quick_challenge_rounds(scope,question,choices,answer,seconds)
      values(p_scope,p_data->>'question',array(select jsonb_array_elements_text(p_data->'choices')),
        (p_data->>'answer')::smallint,(p_data->>'seconds')::smallint) returning * into current_round;
  elsif p_action<>'status' then
    if current_round.id is null or p_round is distinct from current_round.id then
      return jsonb_build_object('error','This round changed. Open the latest challenge.');
    end if;
    moment:=clock_timestamp();
    if teacher and p_action='start' and current_round.phase='waiting' then
      if not exists(select 1 from public.quick_challenge_players where round_id=current_round.id) then
        return jsonb_build_object('error','Wait for at least one student to join.');
      end if;
      update public.quick_challenge_rounds
        set phase='live',starts_at=moment+interval '3 seconds',deadline=moment+make_interval(secs=>seconds+3)
        where id=current_round.id returning * into current_round;
    elsif teacher and p_action='close' and current_round.phase in ('waiting','live') then
      update public.quick_challenge_rounds set phase='reveal'
        where id=current_round.id returning * into current_round;
    elsif not teacher and p_action='join' and current_round.phase='waiting' then
      insert into public.quick_challenge_players(round_id,student,name) values(current_round.id,p_student,p_name)
        on conflict do nothing;
    elsif not teacher and p_action='answer' then
      select * into entrant from public.quick_challenge_players where round_id=current_round.id and student=p_student;
      if entrant.locked_at is null then
        if current_round.phase<>'live' or moment<current_round.starts_at or moment>=current_round.deadline then
          return jsonb_build_object('error','Answers are closed for this round.');
        end if;
        update public.quick_challenge_players
          set choice=(p_data->>'choice')::smallint,locked_at=moment
          where round_id=current_round.id and student=p_student and locked_at is null;
        get diagnostics changed=row_count;
        if changed<>1 then return jsonb_build_object('error','Join the round before it starts.');end if;
        if not exists(select from public.quick_challenge_players where round_id=current_round.id and locked_at is null) then
          update public.quick_challenge_rounds set phase='reveal'
            where id=current_round.id returning * into current_round;
        end if;
      end if;
    else
      return jsonb_build_object('error','That action is unavailable in this round.');
    end if;
  end if;

  if current_round.id is null then return jsonb_build_object('phase','idle');end if;
  moment:=clock_timestamp();
  phase:=case when current_round.phase='live' and moment>=current_round.deadline then 'reveal'
    when current_round.phase='live' and moment<current_round.starts_at then 'arming'
    else current_round.phase end;
  select count(*),count(locked_at) into count_joined,count_locked from public.quick_challenge_players
    where round_id=current_round.id;
  if not teacher then
    select * into entrant from public.quick_challenge_players where round_id=current_round.id and student=p_student;
  end if;
  if phase='reveal' and (teacher or entrant.student is not null) then
    select jsonb_agg(hits order by option) into distribution from (
      select option,count(p.choice) hits from generate_series(0,3) option
      left join public.quick_challenge_players p on p.round_id=current_round.id and p.choice=option
      group by option
    ) options;
    if not teacher and entrant.choice=current_round.answer then
      select 1+count(*) into personal_rank from public.quick_challenge_players
        where round_id=current_round.id and choice=current_round.answer and locked_at<entrant.locked_at;
    end if;
  end if;
  if phase='reveal' and teacher then
    select coalesce(jsonb_agg(row_data order by correct desc,time_taken nulls last,student),'[]'::jsonb)
    into standings from (
      select student,coalesce(choice=current_round.answer,false) as correct,locked_at as time_taken,
        jsonb_build_object('name',name,'choice',choice,'correct',coalesce(choice=current_round.answer,false),
          'timeMs',case when locked_at is not null then round(extract(epoch from locked_at-current_round.starts_at)*1000)::integer end)
          as row_data
      from public.quick_challenge_players where round_id=current_round.id
    ) rows;
  end if;

  return jsonb_build_object('id',current_round.id,'phase',phase,'seconds',current_round.seconds,
    'joined',count_joined,'locked',count_locked,
    'youJoined',entrant.student is not null,'yourChoice',entrant.choice,
    'remainingMs',case when phase='live' then greatest(0,extract(epoch from current_round.deadline-moment)*1000)
      when phase='arming' then greatest(0,extract(epoch from current_round.starts_at-moment)*1000) else 0 end,
    'question',case when (phase in ('live','reveal') and (teacher or entrant.student is not null)) or (teacher and phase='waiting') then current_round.question end,
    'choices',case when (phase in ('live','reveal') and (teacher or entrant.student is not null)) or (teacher and phase='waiting') then current_round.choices end,
    'correctChoice',case when phase='reveal' and (teacher or entrant.student is not null) then current_round.answer end,
    'distribution',distribution,'rank',personal_rank,'standings',standings);
end;
$$;
revoke all on function public.quick_challenge(text,text,uuid,text,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.quick_challenge(text,text,uuid,text,uuid,jsonb) to service_role;
