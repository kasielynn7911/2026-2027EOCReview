alter table public.classroom_makeup_files
  alter column filename drop not null,
  alter column object_path drop not null,
  add column digital_url text,
  add column game_key text,
  add constraint classroom_makeup_content check (
    (filename is not null and object_path is not null and digital_url is null and game_key is null)
    or (filename is null and object_path is null and digital_url is not null and game_key is null)
    or (filename is null and object_path is null and digital_url is null and game_key is not null)
  );

create function public.classroom_publish_makeup_item(
  p_scope text,p_id uuid,p_title text,p_directions text,p_missed_on date,
  p_filename text,p_path text,p_recipients uuid[],p_url text,p_game text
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
  insert into public.classroom_makeup_files(scope,id,title,directions,missed_on,filename,object_path,digital_url,game_key)
    values(p_scope,p_id,p_title,p_directions,p_missed_on,p_filename,p_path,p_url,p_game);
  insert into public.classroom_makeup_recipients(scope,assignment,roster)
    select p_scope,p_id,student from unnest(p_recipients) as student;
end;
$$;
revoke all on function public.classroom_publish_makeup_item(text,uuid,text,text,date,text,text,uuid[],text,text) from public,anon,authenticated;
grant execute on function public.classroom_publish_makeup_item(text,uuid,text,text,date,text,text,uuid[],text,text) to service_role;

create or replace function public.classroom_publish_makeup(
  p_scope text,p_id uuid,p_title text,p_directions text,p_missed_on date,p_filename text,p_path text,p_recipients uuid[]
) returns void language sql security invoker set search_path = '' as $$
  select public.classroom_publish_makeup_item(
    p_scope,p_id,p_title,p_directions,p_missed_on,p_filename,p_path,p_recipients,null,null
  );
$$;
