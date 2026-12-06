create table public.class_lock_in_submissions (
  scope text not null,
  run uuid not null,
  player uuid not null,
  submitted_at timestamptz not null default clock_timestamp(),
  primary key (scope, run, player)
);

alter table public.class_lock_in_submissions enable row level security;
revoke all on public.class_lock_in_submissions from public, anon, authenticated;
grant select, insert on public.class_lock_in_submissions to service_role;

CREATE OR REPLACE FUNCTION public.class_lock_in_event(p_scope text, p_action text, p_player uuid, p_name text, p_data jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  s public.class_lock_in%rowtype;
  teacher boolean := p_player is null;
  player_frozen boolean := false;
  game_locked boolean;
  game_paused boolean;
  active boolean;
  question jsonb;
  response text;
  choice integer;
  attempts jsonb := '[]';
  roster jsonb := '[]';
  grade jsonb;
  turned_in_at timestamptz;
  turned_in_answers integer;
  player_joined boolean := false;
  key text;
  actual_phase text;
  time_left integer;
begin
  -- Serialize round transitions and answer locking in this class.
  if p_action in ('save','start','open','pause','resume','reveal','next','finish','focus','freeze','rule','answer','away','join','submit_lesson') then
    if teacher and p_action='save' then
      insert into public.class_lock_in(scope) values(p_scope) on conflict do nothing;
    end if;
    select * into s from public.class_lock_in where scope=p_scope for update;
  else
    select * into s from public.class_lock_in where scope=p_scope;
  end if;
  if s.scope is null then return jsonb_build_object('phase','setup'); end if;
  key := s.run::text||':'||s.question;
  question := s.questions->s.question;
  select coalesce(bool_or(locked or (game='*' and only_game is not null and only_game<>'lock-in')),false),
    coalesce(bool_or(paused and game='lock-in'),false)
  into game_locked,game_paused
  from public.classroom_game_rules where scope=p_scope and game in ('*','lock-in');
  if not teacher then
    if p_action='join' and s.phase not in ('setup','finished') then
      insert into public.classroom_game_players(scope,game,player,name,touched)
        values(p_scope,'lock-in',p_player,p_name,now())
      on conflict(scope,game,player) do update set touched=excluded.touched,name=excluded.name;
    end if;
    select frozen into player_frozen from public.classroom_game_players
      where scope=p_scope and game='lock-in' and player=p_player;
    player_frozen := coalesce(player_frozen,false);
    select submission.submitted_at into turned_in_at from public.class_lock_in_submissions submission
      where submission.scope=p_scope and submission.run=s.run and submission.player=p_player;
    player_joined := exists(select from public.classroom_game_players participant
        where participant.scope=p_scope and participant.game='lock-in' and participant.player=p_player
          and participant.touched>=s.started_at)
        or exists(select from public.classroom_game_answers a
          where a.scope=p_scope and a.game='lock-in' and a.player=p_player
            and split_part(a.attempt,':',1)=s.run::text);
  end if;

  if teacher then
    if p_action='save' and s.phase in ('setup','finished') then
      update public.class_lock_in set title=p_data->>'title', lesson=p_data->>'lesson',
        questions=p_data->'questions', seconds=(p_data->>'seconds')::integer, phase='setup',
        opened_questions=0,started_at=null
        where scope=p_scope returning * into s;
    elsif p_action='start' and s.phase in ('setup','finished') and jsonb_array_length(s.questions)>0 then
      update public.class_lock_in set run=gen_random_uuid(),phase='teach',question=0,deadline=null,remaining=0,
        opened_questions=0,started_at=clock_timestamp()
        where scope=p_scope returning * into s;
      update public.classroom_game_players set frozen=false where scope=p_scope and game='lock-in' and frozen;
    elsif p_action='open' and s.phase='teach' and not game_locked and not game_paused then
      update public.class_lock_in set phase='open',deadline=clock_timestamp()+make_interval(secs=>s.seconds),
        opened_questions=s.question+1
        where scope=p_scope returning * into s;
    elsif p_action='pause' and s.phase='open' and s.deadline>clock_timestamp() then
      update public.class_lock_in set phase='paused',remaining=greatest(0,ceil(extract(epoch from s.deadline-clock_timestamp())*1000)::integer),
        deadline=null where scope=p_scope returning * into s;
    elsif p_action='resume' and s.phase='paused' and not game_locked and not game_paused then
      update public.class_lock_in set phase='open',deadline=clock_timestamp()+s.remaining*interval '1 millisecond'
        where scope=p_scope returning * into s;
    elsif p_action='reveal' and s.phase in ('open','paused') then
      update public.class_lock_in set phase='reveal',deadline=null where scope=p_scope returning * into s;
    elsif p_action='next' and s.phase='reveal' then
      update public.class_lock_in
        set phase=case when s.question+1<jsonb_array_length(s.questions) then 'teach' else 'finished' end,
        question=least(s.question+1,jsonb_array_length(s.questions)-1),deadline=null
        where scope=p_scope returning * into s;
    elsif p_action='finish' and s.phase<>'setup' then
      update public.class_lock_in set phase='finished',deadline=null where scope=p_scope returning * into s;
    elsif p_action='focus' then
      update public.class_lock_in set focus=(p_data->>'value')::boolean where scope=p_scope returning * into s;
    elsif p_action='freeze' then
      update public.classroom_game_players set frozen=(p_data->>'value')::boolean
        where scope=p_scope and game='lock-in' and player=(p_data->>'player')::uuid;
    elsif p_action='rule' then
      perform public.classroom_game_rule(p_scope,'lock-in',p_data->>'control',(p_data->>'value')::boolean);
    elsif p_action not in ('status','join') then
      return jsonb_build_object('error','This action is unavailable in the current round. Refresh and try again.');
    end if;
  elsif p_action='submit_lesson' then
    if s.phase='setup' or p_data->>'lessonRun' is distinct from s.run::text then
      return jsonb_build_object('error','This lesson has changed. Open it again to check your submission.');
    end if;
    if turned_in_at is null then
      if not player_joined then
        return jsonb_build_object('error','Join the lesson before turning in work.');
      end if;
      -- A selected answer is included only if it is still open and belongs to this question.
      if p_data->>'round'=key and p_data->>'choice' in ('0','1','2','3') and
        not game_locked and not game_paused and not player_frozen and
        s.phase='open' and s.deadline>clock_timestamp() then
        choice := (p_data->>'choice')::integer;
        insert into public.classroom_game_answers(scope,game,player,attempt,prompt,response,expected,explanation,standard,correct)
          values(p_scope,'lock-in',p_player,key,question->>'prompt',question->'choices'->>choice,
            question->'choices'->>((question->>'answer')::integer),question->>'explanation',question->>'standard',
            choice=(question->>'answer')::integer)
          on conflict do nothing;
      end if;
      insert into public.class_lock_in_submissions(scope,run,player)
        values(p_scope,s.run,p_player) returning submitted_at into turned_in_at;
    end if;
  elsif p_action in ('answer','away') then
    if p_data->>'round' is distinct from key then
      return jsonb_build_object('error','That question has changed.');
    end if;
    if p_action='away' and turned_in_at is null and s.focus and s.phase in ('open','paused') then
      update public.classroom_game_players set frozen=true where scope=p_scope and game='lock-in' and player=p_player;
      player_frozen:=true;
    elsif p_action='answer' then
      if turned_in_at is not null then
        return jsonb_build_object('error','You already turned in this lesson.');
      end if;
      if game_locked or game_paused or player_frozen or s.phase<>'open' or s.deadline<=clock_timestamp() then
        return jsonb_build_object('error','This question is closed, locked, or paused.');
      end if;
      if not exists(select from public.classroom_game_players where scope=p_scope and game='lock-in' and player=p_player) then
        return jsonb_build_object('error','Join the lesson before answering.');
      end if;
      choice := (p_data->>'choice')::integer;
      insert into public.classroom_game_answers(scope,game,player,attempt,prompt,response,expected,explanation,standard,correct)
        values(p_scope,'lock-in',p_player,key,question->>'prompt',question->'choices'->>choice,
          question->'choices'->>((question->>'answer')::integer),question->>'explanation',question->>'standard',
          choice=(question->>'answer')::integer)
        on conflict do nothing;
    end if;
  end if;

  actual_phase:=case when s.phase='open' and s.deadline<=clock_timestamp() then 'closed' else s.phase end;
  time_left:=case when actual_phase='open' then greatest(0,ceil(extract(epoch from s.deadline-clock_timestamp())*1000)::integer)
    when actual_phase='paused' then s.remaining else 0 end;
  key := s.run::text||':'||s.question;
  question := s.questions->s.question;
  active := actual_phase in ('open','paused','closed','reveal');
  if p_action='rule' then
    select coalesce(bool_or(locked or (game='*' and only_game is not null and only_game<>'lock-in')),false),
      coalesce(bool_or(paused and game='lock-in'),false)
    into game_locked,game_paused
    from public.classroom_game_rules where scope=p_scope and game in ('*','lock-in');
  end if;
  if teacher then
    select coalesce(jsonb_agg(to_jsonb(a) order by a.created_at desc),'[]') into attempts from (
      select p.name,a.player,a.attempt,a.prompt,a.response,a.standard,a.expected,a.correct,a.created_at
        from public.classroom_game_answers a join public.classroom_game_players p using(scope,game,player)
        where a.scope=p_scope and a.game='lock-in' and split_part(a.attempt,':',1)=s.run::text
        order by a.created_at desc limit 5000
    ) a;
    select coalesce(jsonb_agg(to_jsonb(p) order by p.name),'[]') into roster from (
      select participant.player,participant.name,participant.frozen,score.answered,score.correct,submission.submitted_at
      from public.classroom_game_players participant
      left join public.class_lock_in_submissions submission
        on submission.scope=p_scope and submission.run=s.run and submission.player=participant.player
      cross join lateral (
        select count(*) as answered,count(*) filter(where a.correct) as correct
        from public.classroom_game_answers a where a.scope=p_scope and a.game='lock-in'
          and a.player=participant.player and split_part(a.attempt,':',1)=s.run::text
      ) score
      where participant.scope=p_scope and participant.game='lock-in'
        and (participant.touched>=coalesce(s.started_at,now()-interval '90 seconds') or score.answered>0 or submission.submitted_at is not null)
    ) p;
  else
    if turned_in_at is not null then
      select count(*) into turned_in_answers from public.classroom_game_answers a
        where a.scope=p_scope and a.game='lock-in' and a.player=p_player and split_part(a.attempt,':',1)=s.run::text;
    end if;
    select a.response into response from public.classroom_game_answers a
      where a.scope=p_scope and a.game='lock-in' and a.player=p_player and a.attempt=key;
    if actual_phase='finished' and s.opened_questions>0 and player_joined then
      select jsonb_build_object('correct',count(*) filter(where a.correct),'answered',count(*),'possible',s.opened_questions)
        into grade from public.classroom_game_answers a where a.scope=p_scope and a.game='lock-in'
          and a.player=p_player and split_part(a.attempt,':',1)=s.run::text;
    end if;
  end if;

  return jsonb_build_object('phase',actual_phase,'round',key,'position',s.question+1,
    'total',jsonb_array_length(s.questions),'title',s.title,'focus',s.focus,'timeLeft',time_left,
    'locked',game_locked,'paused',game_paused,'frozen',player_frozen,'response',response,
    'grade',grade,'submittedAt',turned_in_at,'submittedAnswers',turned_in_answers,'canSubmitLesson',player_joined and s.phase<>'setup',
    'question',case when teacher or (active and not game_locked and not game_paused and not player_frozen) then
      case when teacher or actual_phase='reveal' then question else jsonb_build_object('prompt',question->'prompt','choices',question->'choices') end end)
    || case when teacher then jsonb_build_object('lesson',s.lesson,'seconds',s.seconds,'questions',s.questions,
      'attempts',attempts,'roster',roster,'openedQuestions',case when s.phase='setup' then 0 else s.opened_questions end,
      'only',exists(select from public.classroom_game_rules where scope=p_scope and game='*' and only_game='lock-in')) else '{}'::jsonb end;
end;
$function$;
