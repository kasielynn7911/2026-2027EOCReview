alter table public.classroom_daily_responses
  add column draft_version integer not null default 0,
  add column locked_by_teacher boolean not null default false;

create or replace function public.classroom_daily_event(
  p_scope text,p_kind text,p_day date,p_activity uuid,p_action text,p_student uuid,p_name text,p_data jsonb
) returns boolean language plpgsql set search_path='' as $$
declare
  assignment public.classroom_daily_checks%rowtype;
  checkpoint_index integer;
  changed integer;
begin
  perform pg_advisory_xact_lock(hashtextextended(concat_ws(':','daily',p_scope,p_kind,p_day),0));
  select * into assignment from public.classroom_daily_checks
    where scope=p_scope and kind=p_kind and day=p_day and id=p_activity and archived_at is null for update;
  if not found then return false; end if;
  if p_action='focus' then
    update public.classroom_daily_checks set focus=(p_data->>'value')::boolean where id=p_activity;
  elsif p_action='pause' then
    update public.classroom_daily_checks set paused=(p_data->>'value')::boolean where id=p_activity;
  elsif p_action='freeze' then
    update public.classroom_daily_responses set frozen=(p_data->>'value')::boolean,revision=revision+1
      where activity=p_activity and student=p_student and submitted_at is null;
  elsif p_action='start' then
    if assignment.paused then return false; end if;
    insert into public.classroom_daily_responses(activity,student,name) values(p_activity,p_student,p_name)
      on conflict(activity,student) do nothing;
  elsif p_action='draft' and p_kind<>'video' then
    if assignment.paused then return false; end if;
    update public.classroom_daily_responses
      set choice=(p_data->>'choice')::smallint,explanation=p_data->>'explanation',draft_version=draft_version+1
      where activity=p_activity and student=p_student and submitted_at is null and not frozen;
    get diagnostics changed=row_count;
    return changed=1;
  elsif p_action='lock_answer' and p_kind<>'video' then
    update public.classroom_daily_responses set submitted_at=now(),locked_by_teacher=true
      where activity=p_activity and student=p_student and submitted_at is null and choice is not null
        and draft_version=(p_data->>'draftVersion')::integer;
    get diagnostics changed=row_count;
    return changed=1;
  elsif p_action='away' then
    if assignment.focus then
      update public.classroom_daily_responses set frozen=true,revision=revision+1
        where activity=p_activity and student=p_student and submitted_at is null and not frozen
        and revision=(p_data->>'revision')::integer;
    end if;
  elsif p_action='checkpoint' and p_kind='video' then
    checkpoint_index:=(p_data->>'index')::integer;
    if assignment.paused or checkpoint_index < 0 or checkpoint_index >= jsonb_array_length(assignment.checkpoints) then
      return false;
    end if;
    update public.classroom_daily_responses
      set checkpoint_answers=checkpoint_answers || jsonb_build_array(jsonb_build_object(
        'choice',(p_data->>'choice')::integer,'explanation',p_data->>'explanation',
        'correct',(assignment.checkpoints->checkpoint_index->>'answer')::integer=(p_data->>'choice')::integer))
      where activity=p_activity and student=p_student and submitted_at is null and not frozen
        and jsonb_array_length(checkpoint_answers)=checkpoint_index;
    get diagnostics changed=row_count;
    return changed=1 or exists(select from public.classroom_daily_responses
      where activity=p_activity and student=p_student and jsonb_array_length(checkpoint_answers)>checkpoint_index);
  elsif p_action='finish_video' and p_kind='video' then
    if assignment.paused then return false; end if;
    update public.classroom_daily_responses set submitted_at=now()
      where activity=p_activity and student=p_student and submitted_at is null and not frozen
        and jsonb_array_length(checkpoint_answers)=jsonb_array_length(assignment.checkpoints);
    get diagnostics changed=row_count;
    return changed=1 or exists(select from public.classroom_daily_responses
      where activity=p_activity and student=p_student and submitted_at is not null);
  elsif p_action='submit' and p_kind<>'video' then
    if exists(select from public.classroom_daily_responses
      where activity=p_activity and student=p_student and submitted_at is not null) then return true; end if;
    if assignment.paused then return false; end if;
    update public.classroom_daily_responses
      set choice=(p_data->>'choice')::smallint,explanation=p_data->>'explanation',submitted_at=now()
      where activity=p_activity and student=p_student and submitted_at is null and not frozen;
    get diagnostics changed=row_count;
    return changed=1;
  else
    return false;
  end if;
  return true;
end;
$$;
