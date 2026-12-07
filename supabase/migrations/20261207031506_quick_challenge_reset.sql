alter table public.quick_challenge_rounds add column reset_at timestamptz;

CREATE OR REPLACE FUNCTION public.quick_challenge(p_scope text, p_action text, p_student uuid, p_name text, p_round uuid, p_data jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  current_round public.quick_challenge_rounds%rowtype;
  entrant public.quick_challenge_players%rowtype;
  teacher boolean:=p_student is null;
  count_joined integer;
  count_locked integer;
  changed integer;
  picked smallint[];
  key_choices smallint[];
  pending_until timestamptz;
  moment timestamptz;
  phase text;
  standings jsonb:='[]'::jsonb;
  distribution jsonb:='[]'::jsonb;
  personal_rank integer;
  question_set public.quick_challenge_sets%rowtype;
  next_question jsonb;
  previous_round uuid;
  total_questions integer:=1;
  can_advance boolean:=false;
begin
  if p_scope is null or not (p_scope ~ '^a:[1345]$' or p_scope ~ '^b:[0-9a-f-]{36}$') then return jsonb_build_object('error','Choose a class.'); end if;
  moment:=clock_timestamp();
  -- Polling is read-only. The server derives the reveal from the deadline even if the teacher closes the dashboard.
  if p_action<>'status' then perform pg_advisory_xact_lock(hashtextextended('quick-challenge:'||p_scope,0)); end if;
  select * into current_round from public.quick_challenge_rounds
    where scope=p_scope order by created_at desc,id desc limit 1;

  if current_round.set_id is not null then
    select * into question_set from public.quick_challenge_sets where id=current_round.set_id;
  end if;

  if teacher and p_action='post' then
    if current_round.reset_at is null and (current_round.phase='waiting' or (current_round.phase='live' and greatest(current_round.deadline,current_round.reasoning_until)>moment)) then
      return jsonb_build_object('error','Finish the current round before posting another set.');
    end if;
    if question_set.id is not null and question_set.ended_at is null
      and current_round.question_number<jsonb_array_length(question_set.questions) then
      return jsonb_build_object('error','Finish or end the current set before posting another.');
    end if;
    insert into public.quick_challenge_sets(scope,questions)
      values(p_scope,coalesce(p_data->'questions',jsonb_build_array(p_data))) returning * into question_set;
    next_question:=question_set.questions->0;
    insert into public.quick_challenge_rounds(scope,question,choices,answer,answer_set,seconds,set_id)
      values(p_scope,next_question->>'question',array(select jsonb_array_elements_text(next_question->'choices')),
        (next_question->>'answer')::smallint,
        case when next_question ? 'answers' then array(select value::smallint from jsonb_array_elements_text(next_question->'answers')) end,(p_data->>'seconds')::smallint,question_set.id) returning * into current_round;
  elsif p_action<>'status' then
    if current_round.id is null or p_round is distinct from current_round.id then
      return jsonb_build_object('error','This round changed. Open the latest challenge.');
    end if;
    moment:=clock_timestamp();
    if current_round.reset_at is not null then
      return jsonb_build_object('error','This Quick Challenge was reset. Refresh to see the current challenge.');
    end if;
    if teacher and p_action='reset' then
      if question_set.id is not null then
        update public.quick_challenge_sets set ended_at=coalesce(ended_at,moment) where id=question_set.id;
      end if;
      -- Preserve completed rounds in history. An interrupted round remains recorded but is excluded from results.
      update public.quick_challenge_rounds
        set reset_at=moment,
          phase=case when current_round.phase='live' and greatest(current_round.deadline,current_round.reasoning_until)<=moment then 'reveal' else current_round.phase end
        where id=current_round.id;
      return jsonb_build_object('phase','idle','resetDraft',jsonb_build_object(
        'questions',coalesce(question_set.questions,jsonb_build_array(jsonb_build_object(
          'question',current_round.question,'choices',current_round.choices,
          'answers',coalesce(current_round.answer_set,array[current_round.answer])))),
        'seconds',current_round.seconds));
    elsif teacher and p_action='start' and current_round.phase='waiting' then
      if not exists(select 1 from public.quick_challenge_players where round_id=current_round.id) then
        return jsonb_build_object('error','Wait for at least one student to join.');
      end if;
      update public.quick_challenge_rounds
        set phase='live',starts_at=moment+interval '3 seconds',deadline=moment+make_interval(secs=>seconds+3)
        where id=current_round.id returning * into current_round;
    elsif teacher and p_action='close' and current_round.phase in ('waiting','live') then
      update public.quick_challenge_rounds set phase=case when reasoning_until>moment then 'live' else 'reveal' end,
            deadline=least(deadline,moment)
        where id=current_round.id returning * into current_round;
    elsif teacher and p_action in ('next','end_set') then
      if (current_round.phase<>'reveal' and not (current_round.phase='live' and greatest(current_round.deadline,current_round.reasoning_until)<=moment))
        or question_set.id is null or question_set.ended_at is not null
        or current_round.question_number>=jsonb_array_length(question_set.questions) then
        return jsonb_build_object('error','Reveal the current answer before going to the next question.');
      end if;
      if p_action='end_set' then
        update public.quick_challenge_sets set ended_at=moment where id=question_set.id returning * into question_set;
      else
        previous_round:=current_round.id;
        next_question:=question_set.questions->current_round.question_number;
        insert into public.quick_challenge_rounds(scope,question,choices,answer,answer_set,seconds,set_id,question_number)
          values(p_scope,next_question->>'question',array(select jsonb_array_elements_text(next_question->'choices')),
            (next_question->>'answer')::smallint,
        case when next_question ? 'answers' then array(select value::smallint from jsonb_array_elements_text(next_question->'answers')) end,current_round.seconds,question_set.id,current_round.question_number+1)
          returning * into current_round;
        insert into public.quick_challenge_players(round_id,student,name)
          select current_round.id,student,name from public.quick_challenge_players where round_id=previous_round;
      end if;
    elsif not teacher and p_action='join' and current_round.phase='waiting' then
      insert into public.quick_challenge_players(round_id,student,name) values(current_round.id,p_student,p_name)
        on conflict do nothing;
    elsif not teacher and p_action='answer' then
      select * into entrant from public.quick_challenge_players where round_id=current_round.id and student=p_student;
      if entrant.locked_at is null then
        if current_round.phase<>'live' or moment<current_round.starts_at or moment>=current_round.deadline then
          return jsonb_build_object('error','Answers are closed for this round.');
        end if;
        picked:=case when p_data ? 'choices' then
          array(select distinct value::smallint from jsonb_array_elements_text(p_data->'choices') order by 1)
          else array[(p_data->>'choice')::smallint] end;
        if cardinality(picked)=0 or array_position(picked,null) is not null
          or picked[1]<0 or picked[cardinality(picked)]>=cardinality(current_round.choices)
          or (coalesce(cardinality(current_round.answer_set),1)=1 and cardinality(picked)<>1) then
          return jsonb_build_object('error','Choose valid answers for this question.');
        end if;
        update public.quick_challenge_players
          set choice=picked[1],choice_set=picked,locked_at=moment
          where round_id=current_round.id and student=p_student and locked_at is null;
        get diagnostics changed=row_count;
        if changed<>1 then return jsonb_build_object('error','Join the round before it starts.');end if;
        if current_round.require_reasoning then
          update public.quick_challenge_rounds set reasoning_until=moment+interval '1 minute'
            where id=current_round.id returning * into current_round;
        end if;
        if not exists(select from public.quick_challenge_players where round_id=current_round.id and locked_at is null) then
          update public.quick_challenge_rounds
            set deadline=moment,phase=case when require_reasoning then 'live' else 'reveal' end
            where id=current_round.id returning * into current_round;
        end if;
      end if;
    elsif not teacher and p_action='explain' then
      select * into entrant from public.quick_challenge_players where round_id=current_round.id and student=p_student;
      if not current_round.require_reasoning or entrant.locked_at is null then
        return jsonb_build_object('error','Lock in an answer before explaining it.');
      end if;
      if entrant.reasoning is null then
        if current_round.phase<>'live' or moment>=entrant.locked_at+interval '1 minute' then
          return jsonb_build_object('error','Your one-minute explanation window has ended.');
        end if;
        if coalesce(char_length(btrim(p_data->>'reasoning')),0) not between 1 and 2000 then
          return jsonb_build_object('error','Enter an explanation (1 to 2,000 characters).');
        end if;
        update public.quick_challenge_players set reasoning=btrim(p_data->>'reasoning')
          where round_id=current_round.id and student=p_student;
        select max(locked_at+interval '1 minute') into pending_until
          from public.quick_challenge_players where round_id=current_round.id and reasoning is null;
        update public.quick_challenge_rounds set reasoning_until=pending_until
          where id=current_round.id returning * into current_round;
      end if;
    else
      return jsonb_build_object('error','That action is unavailable in this round.');
    end if;
  end if;

  if current_round.id is null or current_round.reset_at is not null then return jsonb_build_object('phase','idle');end if;
  key_choices:=coalesce(current_round.answer_set,array[current_round.answer]);
  moment:=clock_timestamp();
  phase:=case when current_round.phase='live' and moment>=greatest(current_round.deadline,current_round.reasoning_until) then 'reveal'
    when current_round.phase='live' and moment>=current_round.deadline then 'reasoning'
    when current_round.phase='live' and moment<current_round.starts_at then 'arming'
    else current_round.phase end;
  select count(*),count(locked_at) into count_joined,count_locked from public.quick_challenge_players
    where round_id=current_round.id;
  if not teacher then
    select * into entrant from public.quick_challenge_players where round_id=current_round.id and student=p_student;
  end if;
  if phase='reveal' and (teacher or entrant.student is not null) then
    select jsonb_agg(hits order by option) into distribution from (
      select option,count(p.choice) hits from generate_series(0,cardinality(current_round.choices)-1) option
      left join public.quick_challenge_players p on p.round_id=current_round.id and option=any(coalesce(p.choice_set,array[p.choice]))
      group by option
    ) options;
    if not teacher and coalesce(entrant.choice_set,array[entrant.choice])=key_choices then
      select 1+count(*) into personal_rank from public.quick_challenge_players
        where round_id=current_round.id and coalesce(choice_set,array[choice])=key_choices and locked_at<entrant.locked_at;
    end if;
  end if;
  if phase='reveal' and teacher then
    select coalesce(jsonb_agg(row_data order by correct desc,time_taken nulls last,student),'[]'::jsonb)
    into standings from (
      select student,coalesce(coalesce(choice_set,array[choice])=key_choices,false) as correct,locked_at as time_taken,
        jsonb_build_object('name',name,'choice',choice,'choices',case when choice is not null then coalesce(choice_set,array[choice]) end,'reasoning',reasoning,'correct',coalesce(coalesce(choice_set,array[choice])=key_choices,false),
          'timeMs',case when locked_at is not null then round(extract(epoch from locked_at-current_round.starts_at)*1000)::integer end)
          as row_data
      from public.quick_challenge_players where round_id=current_round.id
    ) rows;
  end if;

  total_questions:=coalesce(jsonb_array_length(question_set.questions),1);
  can_advance:=teacher and phase='reveal' and question_set.ended_at is null and current_round.question_number<total_questions;
  return jsonb_build_object('id',current_round.id,'phase',phase,'seconds',current_round.seconds,
    'questionNumber',current_round.question_number,'questionCount',total_questions,'canAdvance',can_advance,
    'joined',count_joined,'locked',count_locked,
    'youJoined',entrant.student is not null,'yourChoice',entrant.choice,'yourChoices',case when entrant.choice is not null then coalesce(entrant.choice_set,array[entrant.choice]) end,
    'multiSelect',cardinality(key_choices)>1,
    'reasoningRequired',current_round.require_reasoning,
    'reasoningSubmitted',entrant.reasoning is not null,
    'reasoningRemainingMs',case when current_round.require_reasoning and phase in ('live','reasoning')
      and entrant.reasoning is null and entrant.locked_at is not null
      then greatest(0,extract(epoch from entrant.locked_at+interval '1 minute'-moment)*1000) else 0 end,
    'remainingMs',case when phase='reasoning' then greatest(0,extract(epoch from current_round.reasoning_until-moment)*1000)
      else case when phase='live' then greatest(0,extract(epoch from current_round.deadline-moment)*1000)
      when phase='arming' then greatest(0,extract(epoch from current_round.starts_at-moment)*1000) else 0 end end,
    'question',case when (phase in ('live','reasoning','reveal') and (teacher or entrant.student is not null)) or (teacher and phase='waiting') then current_round.question end,
    'choices',case when (phase in ('live','reasoning','reveal') and (teacher or entrant.student is not null)) or (teacher and phase='waiting') then current_round.choices end,
    'correctChoice',case when phase='reveal' and (teacher or entrant.student is not null) then current_round.answer end,
    'correctChoices',case when phase='reveal' and (teacher or entrant.student is not null) then key_choices end,
    'distribution',distribution,'rank',personal_rank,'standings',standings);
end;
$function$;
