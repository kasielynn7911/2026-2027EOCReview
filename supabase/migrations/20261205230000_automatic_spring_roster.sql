create extension if not exists pg_cron;

create table public.classroom_spring_cutover (
  term_start date primary key,
  completed_at timestamptz not null default clock_timestamp()
);
alter table public.classroom_spring_cutover enable row level security;
revoke all on public.classroom_spring_cutover from public, anon, authenticated;
grant select on public.classroom_spring_cutover to service_role;

create function public.activate_spring_2027_rosters()
returns boolean language plpgsql set search_path = '' as $$
declare
  cutover_at constant timestamptz := timestamp '2027-01-03 00:00:00' at time zone 'America/Chicago';
  spring_start constant date := date '2027-01-04';
  class_block smallint;
  class_scope text;
  saved_archive uuid;
  saved_grades jsonb;
  saved_aliases jsonb;
  saved_players jsonb;
  saved_answers jsonb;
  game_ids uuid[];
begin
  if statement_timestamp() < cutover_at then
    return false;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('classroom:spring-2027',0));
  if exists (select from public.classroom_spring_cutover where classroom_spring_cutover.term_start = spring_start) then
    return true;
  end if;

  lock table public.classroom_spring_roster, public.classroom_roster_names
    in share row exclusive mode;
  if (select count(distinct scope) from public.classroom_spring_roster
      where start_on = spring_start) <> 4 then
    raise exception 'The spring cutover requires rosters for Blocks 1, 3, 4, and TCT.';
  end if;
  if exists (select from public.classroom_spring_roster where start_on = spring_start
      group by scope, lower(btrim(name)) having count(*) > 1) then
    raise exception 'The spring rosters contain duplicate names within a block.';
  end if;

  foreach class_block in array array[1,3,4,5]::smallint[] loop
    class_scope := 'a:' || class_block;
    select coalesce(jsonb_agg(to_jsonb(g)), '[]') into saved_grades
      from public.teacher_daily_grades g where g.scope = class_scope;
    select coalesce(jsonb_agg(to_jsonb(a)), '[]') into saved_aliases
      from public.teacher_grade_aliases a where a.block = class_block;
    select array(select id from public.tomcat_teacher_games where block = class_block) into game_ids;

    saved_archive := public.tomcat_archive_block(class_block, 'Fall 2026 · Spring 2027 cutover');

    -- The existing archive already handles Lock-In and campaign answers.
    -- Preserve other game results before clearing the remaining live player rows.
    select coalesce(jsonb_agg(to_jsonb(p)), '[]') into saved_players
      from public.classroom_game_players p where p.scope = class_scope;
    select coalesce(jsonb_agg(to_jsonb(a)), '[]') into saved_answers
      from public.classroom_game_answers a where a.scope = class_scope;
    update public.tomcat_class_archives
      set snapshot = snapshot || jsonb_build_object(
        'teacher_daily_grades', saved_grades,
        'teacher_grade_aliases', saved_aliases,
        'classroom_game_players', saved_players,
        'classroom_game_answers', saved_answers),
        counts = counts || jsonb_build_object(
          'teacher_daily_grades', jsonb_array_length(saved_grades),
          'teacher_grade_aliases', jsonb_array_length(saved_aliases),
          'classroom_game_players', jsonb_array_length(saved_players),
          'classroom_game_answers', jsonb_array_length(saved_answers))
      where id = saved_archive;

    delete from public.classroom_game_players where scope = class_scope;
    update public.tomcat_teacher_games set block = class_block where id = any(game_ids);
    update public.classroom_hall_pass_visits set status = 'canceled'
      where scope = class_scope and status in ('waiting', 'out');

    insert into public.classroom_roster_names(scope, name, name_key)
      select scope, name, lower(btrim(name)) from public.classroom_spring_roster
      where start_on = spring_start and scope = class_scope order by position;
  end loop;

  insert into public.classroom_spring_cutover(term_start) values (spring_start);
  return true;
end;
$$;
revoke all on function public.activate_spring_2027_rosters() from public, anon, authenticated, service_role;

-- 06:00 UTC is midnight in Tennessee on January 3. Retry within the same week
-- if a transient failure prevents the first run from completing.
select cron.schedule('activate-spring-2027-rosters', '*/5 * 3-9 1 *', $job$
  do $run$
  begin
    if current_date between date '2027-01-03' and date '2027-01-09'
      and public.activate_spring_2027_rosters() then
      perform cron.unschedule('activate-spring-2027-rosters');
    end if;
  end;
  $run$;
$job$);
