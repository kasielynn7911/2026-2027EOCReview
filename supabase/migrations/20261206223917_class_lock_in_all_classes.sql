create function public.class_lock_in_publish_group(p_plan jsonb,p_version integer,p_group text)
returns boolean language plpgsql set search_path='' as $$
declare
  group_draft public.class_lock_in_drafts%rowtype;
  targets text[];
  target text;
begin
  if p_group='a:all' then
    targets:=array['a:1','a:3','a:4','a:5'];
  elsif p_group='b:all' then
    select array_agg('b:'||id::text order by id) into targets from public.biology_classes;
  end if;
  if coalesce(cardinality(targets),0)=0 then return false; end if;

  select * into group_draft from public.class_lock_in_drafts where scope=p_group for update;
  if group_draft.scope is null or group_draft.version is distinct from p_version then return false; end if;

  insert into public.class_lock_in(scope) select unnest(targets) on conflict do nothing;
  perform 1 from public.class_lock_in where scope=any(targets) order by scope for update;
  if exists(select from public.class_lock_in where scope=any(targets) and phase not in ('setup','finished')) then
    return false;
  end if;

  foreach target in array targets loop
    perform public.class_lock_in_event(target,'save',null,null,p_plan);
    insert into public.class_lock_in_drafts(scope,content) values (target,group_draft.content)
      on conflict(scope) do update set content=excluded.content,version=class_lock_in_drafts.version+1;
  end loop;
  return true;
end;
$$;
revoke all on function public.class_lock_in_publish_group(jsonb,integer,text) from public,anon,authenticated;
grant execute on function public.class_lock_in_publish_group(jsonb,integer,text) to service_role;
