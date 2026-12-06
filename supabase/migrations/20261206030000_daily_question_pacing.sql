create table public.classroom_daily_question_bank (
  packet text primary key check (packet ~ '^[a-f0-9]{20}$'),
  items jsonb not null check (jsonb_typeof(items)='array')
);
alter table public.classroom_daily_question_bank enable row level security;
revoke all on public.classroom_daily_question_bank from public,anon,authenticated;
grant select on public.classroom_daily_question_bank to service_role;

alter table public.classroom_daily_checks add column time_limit_seconds integer
  check (time_limit_seconds is null or (kind='bellwork' and time_limit_seconds between 60 and 420 and time_limit_seconds%60=0));
alter table public.classroom_daily_responses add column started_at timestamptz not null default now();

create or replace function public.classroom_daily_publish(p_scope text,p_kind text,p_day date,p_content jsonb)
returns uuid language plpgsql set search_path='' as $$
declare
  activity uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended(concat_ws(':','daily',p_scope,p_kind,p_day),0));
  insert into public.classroom_daily_checks(scope,kind,day,title,standard,prompt,choices,answer,asset,focus,video,checkpoints,time_limit_seconds)
  values(p_scope,p_kind,p_day,p_content->>'title',p_content->>'standard',p_content->>'prompt',
    array(select jsonb_array_elements_text(p_content->'choices')),(p_content->>'answer')::smallint,
    nullif(p_content->'asset','null'::jsonb),(p_content->>'focus')::boolean,
    nullif(p_content->'video','null'::jsonb),coalesce(p_content->'checkpoints','[]'::jsonb),(p_content->>'timeLimitSeconds')::integer)
  on conflict(scope,kind,day) do update set
    title=excluded.title,standard=excluded.standard,prompt=excluded.prompt,
    choices=excluded.choices,answer=excluded.answer,asset=excluded.asset,focus=excluded.focus,
    video=excluded.video,checkpoints=excluded.checkpoints,time_limit_seconds=excluded.time_limit_seconds
  where classroom_daily_checks.archived_at is null
    and not exists(select from public.classroom_daily_responses r where r.activity=classroom_daily_checks.id)
  returning id into activity;
  return activity;
end;
$$;
