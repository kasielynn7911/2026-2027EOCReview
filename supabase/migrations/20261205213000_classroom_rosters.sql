create table public.classroom_roster_names (
  scope text not null,
  id uuid not null default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 40),
  name_key text not null,
  student uuid,
  link_digest text,
  link_expires timestamptz,
  archived_at timestamptz,
  primary key(scope,id)
);
create unique index classroom_roster_active_name on public.classroom_roster_names(scope,name_key) where archived_at is null;
create unique index classroom_roster_active_student on public.classroom_roster_names(scope,student) where archived_at is null and student is not null;
create unique index classroom_roster_link_code on public.classroom_roster_names(link_digest) where link_digest is not null;

create table public.classroom_makeup_files (
  scope text not null,
  id uuid not null,
  title text not null,
  directions text not null default '',
  missed_on date not null,
  filename text not null,
  object_path text not null unique,
  posted_at timestamptz not null default now(),
  primary key(scope,id)
);
create table public.classroom_makeup_recipients (
  scope text not null,
  assignment uuid not null,
  roster uuid not null,
  primary key(scope,assignment,roster),
  foreign key(scope,assignment) references public.classroom_makeup_files(scope,id) on delete cascade,
  foreign key(scope,roster) references public.classroom_roster_names(scope,id)
);
create index classroom_makeup_by_student on public.classroom_makeup_recipients(scope,roster);
create index classroom_makeup_recent on public.classroom_makeup_files(scope,posted_at desc);

alter table public.classroom_roster_names enable row level security;
alter table public.classroom_makeup_files enable row level security;
alter table public.classroom_makeup_recipients enable row level security;
revoke all on public.classroom_roster_names,public.classroom_makeup_files,public.classroom_makeup_recipients
  from public,anon,authenticated;
grant select,insert,update,delete on public.classroom_roster_names,public.classroom_makeup_files,public.classroom_makeup_recipients
  to service_role;
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
  values ('classroom-makeup','classroom-makeup',false,15728640,array['application/octet-stream']);

create function public.classroom_publish_makeup(
  p_scope text,p_id uuid,p_title text,p_directions text,p_missed_on date,p_filename text,p_path text,p_recipients uuid[]
) returns void language plpgsql security invoker set search_path = '' as $$
declare
  active_count integer;
begin
  perform pg_advisory_xact_lock(hashtextextended('classroom-roster:'||p_scope,0));
  if exists(select from public.classroom_makeup_files where scope=p_scope and id=p_id) then return; end if;
  if coalesce(cardinality(p_recipients),0) not between 1 and 100 then
    raise exception 'Choose students in this class.' using errcode='22023';
  end if;
  select count(*) into active_count from public.classroom_roster_names
    where scope=p_scope and id=any(p_recipients) and archived_at is null;
  if active_count<>cardinality(p_recipients) then
    raise exception 'The roster changed. Refresh and choose students in this class.' using errcode='22023';
  end if;
  insert into public.classroom_makeup_files(scope,id,title,directions,missed_on,filename,object_path)
    values(p_scope,p_id,p_title,p_directions,p_missed_on,p_filename,p_path);
  insert into public.classroom_makeup_recipients(scope,assignment,roster)
    select p_scope,p_id,student from unnest(p_recipients) as student;
end;
$$;
revoke all on function public.classroom_publish_makeup(text,uuid,text,text,date,text,text,uuid[]) from public,anon,authenticated;
grant execute on function public.classroom_publish_makeup(text,uuid,text,text,date,text,text,uuid[]) to service_role;

create function public.classroom_archive_roster() returns trigger
language plpgsql security invoker set search_path = '' as $$
declare
  class_scope text := 'a:'||new.block::text;
begin
  perform pg_advisory_xact_lock(hashtextextended('classroom-roster:'||class_scope,0));
  update public.classroom_roster_names set archived_at=now(),link_digest=null,link_expires=null
    where scope=class_scope and archived_at is null;
  return new;
end;
$$;
revoke all on function public.classroom_archive_roster() from public,anon,authenticated;
grant execute on function public.classroom_archive_roster() to service_role;
create trigger classroom_archive_roster after insert on public.tomcat_class_archives
  for each row execute function public.classroom_archive_roster();
