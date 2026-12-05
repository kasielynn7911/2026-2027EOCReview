create table public.classroom_daily_checks (
  id uuid primary key default gen_random_uuid(),
  scope text not null check (scope ~ '^a:[1345]$' or scope ~ '^b:[a-f0-9-]{36}$'),
  kind text not null check (kind in ('bellwork','exit-ticket','video')),
  day date not null,
  title text not null,
  standard text not null,
  prompt text not null,
  choices text[] not null,
  answer smallint check (answer between 0 and 3),
  asset jsonb,
  video jsonb,
  checkpoints jsonb not null default '[]'::jsonb,
  focus boolean not null default true,
  paused boolean not null default false,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  unique(scope,kind,day),
  check ((kind='video' and video is not null and jsonb_array_length(checkpoints)>0 and answer is null)
    or (kind<>'video' and video is null and cardinality(choices)=4 and answer is not null))
);

create table public.classroom_daily_responses (
  activity uuid not null references public.classroom_daily_checks(id) on delete cascade,
  student uuid not null,
  name text not null,
  frozen boolean not null default false,
  revision integer not null default 0,
  choice smallint check (choice between 0 and 3),
  explanation text,
  checkpoint_answers jsonb not null default '[]'::jsonb,
  submitted_at timestamptz,
  primary key(activity,student)
);

alter table public.classroom_daily_checks enable row level security;
alter table public.classroom_daily_responses enable row level security;
revoke all on public.classroom_daily_checks,public.classroom_daily_responses from public,anon,authenticated;
grant select,insert,update on public.classroom_daily_checks,public.classroom_daily_responses to service_role;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('daily-check-files','daily-check-files',false,15728640,
  array['application/pdf','image/jpeg','image/png','image/webp','image/gif','image/avif','image/bmp',
  'image/tiff','image/heic','image/heif'])
on conflict(id) do nothing;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('classroom-lesson-videos','classroom-lesson-videos',false,52428800,array['video/mp4','video/webm'])
on conflict(id) do nothing;

create function public.classroom_daily_publish(p_scope text,p_kind text,p_day date,p_content jsonb)
returns uuid language plpgsql set search_path='' as $$
declare
  activity uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended(concat_ws(':','daily',p_scope,p_kind,p_day),0));
  insert into public.classroom_daily_checks(scope,kind,day,title,standard,prompt,choices,answer,asset,focus,video,checkpoints)
  values(p_scope,p_kind,p_day,p_content->>'title',p_content->>'standard',p_content->>'prompt',
    array(select jsonb_array_elements_text(p_content->'choices')),(p_content->>'answer')::smallint,
    nullif(p_content->'asset','null'::jsonb),(p_content->>'focus')::boolean,
    nullif(p_content->'video','null'::jsonb),coalesce(p_content->'checkpoints','[]'::jsonb))
  on conflict(scope,kind,day) do update set
    title=excluded.title,standard=excluded.standard,prompt=excluded.prompt,
    choices=excluded.choices,answer=excluded.answer,asset=excluded.asset,focus=excluded.focus,
    video=excluded.video,checkpoints=excluded.checkpoints
  where classroom_daily_checks.archived_at is null
    and not exists(select from public.classroom_daily_responses r where r.activity=classroom_daily_checks.id)
  returning id into activity;
  return activity;
end;
$$;

create function public.classroom_daily_event(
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

revoke all on function public.classroom_daily_publish(text,text,date,jsonb) from public,anon,authenticated;
revoke all on function public.classroom_daily_event(text,text,date,uuid,text,uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.classroom_daily_publish(text,text,date,jsonb) to service_role;
grant execute on function public.classroom_daily_event(text,text,date,uuid,text,uuid,text,jsonb) to service_role;

create function public.archive_classroom_daily_checks() returns trigger
language plpgsql set search_path='' as $$
begin
  update public.classroom_daily_checks set archived_at=new.archived_at
    where scope='a:'||new.block and archived_at is null
    and day<(new.archived_at at time zone 'America/Chicago')::date;
  return new;
end;
$$;
revoke all on function public.archive_classroom_daily_checks() from public,anon,authenticated;
create trigger archive_daily_checks after insert on public.tomcat_class_archives
for each row execute function public.archive_classroom_daily_checks();
