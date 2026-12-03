create table public.tomcat_class_archives (
  id uuid primary key default gen_random_uuid(),
  block smallint not null check (block in (1,3,4,5)),
  term text not null,
  archived_at timestamptz not null default now(),
  counts jsonb not null,
  snapshot jsonb not null
);
alter table public.tomcat_class_archives enable row level security;
revoke all on public.tomcat_class_archives from anon,authenticated;

create or replace function public.tomcat_archive_block(p_block smallint,p_term text)
returns uuid language plpgsql set search_path=public as $$
declare
  archive_id uuid;
  records jsonb;
  summary jsonb;
  winter jsonb;
  race_block smallint := case when p_block=5 then 0 else p_block end;
  race_ids text[];
  assessment_ids uuid[];
  race_players uuid[];
  review_ids uuid[];
  account_ids uuid[];
begin
  if p_block not in(1,3,4,5) or nullif(trim(p_term),'') is null then
    raise exception 'Choose a block and semester.' using errcode='22023';
  end if;
  lock table tomcat_winter_classes,tomcat_review_sessions,tomcat_review_events,tomcat_eoc_sessions,
    tomcat_eoc_submissions,tomcat_assessment_attempts,tomcat_assessment_rooms,tomcat_student_sessions,
    tomcat_student_accounts,tomcat_student_progress,tomcat_class_help,tomcat_game_rooms,
    tomcat_race_rooms,tomcat_race_players,tomcat_race_attempts,tomcat_timed_race_drafts,
    tomcat_focus_classes,tomcat_teacher_games in share row exclusive mode;
  select state into winter from tomcat_winter_classes where block=p_block;
  if winter is null then raise exception 'Class not found.' using errcode='22023';end if;

  select array(select id from tomcat_review_sessions where block=p_block) into review_ids;
  select array(select id from tomcat_assessment_rooms where block=p_block) into assessment_ids;
  select array(select id from tomcat_student_accounts where block=p_block) into account_ids;
  select array(select code from tomcat_race_rooms where block=race_block) into race_ids;
  select array(select id from tomcat_race_players where room_code=any(race_ids)) into race_players;

  -- Convert token-keyed live objects to rows before making the archive exportable.
  winter:=jsonb_set(winter,'{court,players}',coalesce(
    (select jsonb_agg(value-'recentDepartures'-'questionSwap') from jsonb_each(coalesce(winter->'court'->'players','{}'))),'[]'),true);
  winter:=jsonb_set(winter,'{rescue,players}',coalesce(
    (select jsonb_agg(value-'recentDepartures'-'questionSwap') from jsonb_each(coalesce(winter->'rescue'->'players','{}'))),'[]'),true);
  winter:=winter-'sectionFocus'-'obbyFocus';

  records:=jsonb_build_object(
    'winter_games_and_assignments',winter,
    'worksheet_sessions',coalesce((select jsonb_agg(to_jsonb(t)) from tomcat_eoc_sessions t where block=p_block),'[]'),
    'submitted_worksheets',coalesce((select jsonb_agg(to_jsonb(t)) from tomcat_eoc_submissions t where block=p_block),'[]'),
    'review_sessions',coalesce((select jsonb_agg(to_jsonb(t)-'token_hash') from tomcat_review_sessions t where id=any(review_ids)),'[]'),
    'review_answers',coalesce((select jsonb_agg(to_jsonb(t)) from tomcat_review_events t where session_id=any(review_ids)),'[]'),
    'test_rooms',coalesce((select jsonb_agg(to_jsonb(t)) from tomcat_assessment_rooms t where id=any(assessment_ids)),'[]'),
    'test_attempts',coalesce((select jsonb_agg(to_jsonb(t)-'token_hash'-'last_departure') from tomcat_assessment_attempts t where room_id=any(assessment_ids)),'[]'),
    'student_accounts',coalesce((select jsonb_agg(to_jsonb(t)-'salt'-'password_hash'-'temporary_until'-'credential_version') from tomcat_student_accounts t where id=any(account_ids)),'[]'),
    'saved_game_and_worksheet_progress',coalesce((select jsonb_agg(to_jsonb(t)-'revision') from tomcat_student_progress t where account_id=any(account_ids)
      and slot not in ('test','race','winter:court','winter:rescue')),'[]'),
    'private_help',coalesce((select jsonb_agg(to_jsonb(t)-'token_hash') from tomcat_class_help t where block=p_block),'[]'),
    'races',coalesce((select jsonb_agg(to_jsonb(t)) from tomcat_race_rooms t where code=any(race_ids)),'[]'),
    'racers',coalesce((select jsonb_agg(to_jsonb(t)-'token_hash') from tomcat_race_players t where id=any(race_players)),'[]'),
    'race_answers',coalesce((select jsonb_agg(to_jsonb(t)) from tomcat_race_attempts t where player_id=any(race_players)),'[]'),
    'race_drafts',coalesce((select jsonb_agg(to_jsonb(t)) from tomcat_timed_race_drafts t where player_id=any(race_players)),'[]'),
    'multiplayer_rooms',coalesce((select jsonb_agg(to_jsonb(t)-'players'||jsonb_build_object('players',
      coalesce((select jsonb_agg(player-'user') from jsonb_array_elements(t.players) player),'[]')))
      from tomcat_game_rooms t where block=p_block),'[]'),
    'custom_games',coalesce((select jsonb_agg(jsonb_build_object('id',id,'title',title,'theme',theme)) from tomcat_teacher_games where block=p_block),'[]')
  );
  select jsonb_object_agg(key,jsonb_array_length(value))
    into summary from jsonb_each(records) where jsonb_typeof(value)='array';
  insert into tomcat_class_archives(block,term,counts,snapshot)
    values (p_block,left(trim(p_term),65),summary,records) returning id into archive_id;

  delete from tomcat_eoc_sessions where block=p_block;
  delete from tomcat_eoc_submissions where block=p_block;
  delete from tomcat_review_sessions where id=any(review_ids);
  delete from tomcat_assessment_attempts where room_id=any(assessment_ids);
  delete from tomcat_assessment_rooms where id=any(assessment_ids);
  delete from tomcat_student_accounts where id=any(account_ids);
  delete from tomcat_class_help where block=p_block;
  delete from tomcat_race_rooms where code=any(race_ids);
  delete from tomcat_game_rooms where block=p_block;
  delete from tomcat_focus_classes where block=p_block;
  update tomcat_teacher_games set block=null where block=p_block;
  update tomcat_winter_classes set state=jsonb_build_object('gamesLocked',false,'schedule','[]'::jsonb,'makeup','[]'::jsonb,'archive','[]'::jsonb),
    version=version+1 where block=p_block;
  return archive_id;
end;
$$;
revoke all on function public.tomcat_archive_block(smallint,text) from public,anon,authenticated;
grant execute on function public.tomcat_archive_block(smallint,text) to service_role;
