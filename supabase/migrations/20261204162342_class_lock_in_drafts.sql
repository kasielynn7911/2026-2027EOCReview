create table public.class_lock_in_drafts (
  scope text primary key,
  version integer not null default 1 check (version>0),
  content jsonb not null
);
alter table public.class_lock_in_drafts enable row level security;
revoke all on public.class_lock_in_drafts from public,anon,authenticated;
grant select,insert,update on public.class_lock_in_drafts to service_role;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('class-lock-in-files','class-lock-in-files',false,26214400,
  array['application/pdf','image/jpeg','image/png','image/webp','image/gif','image/avif','image/bmp',
    'text/plain','text/csv','text/tab-separated-values','text/markdown','application/json'])
on conflict(id) do nothing;

create function public.class_lock_in_publish_group(p_plan jsonb,p_version integer)
returns boolean language plpgsql set search_path='' as $$
declare
  group_draft public.class_lock_in_drafts%rowtype;
  target text;
begin
  select * into group_draft from public.class_lock_in_drafts where scope='a:all' for update;
  if group_draft.scope is null or group_draft.version is distinct from p_version then return false; end if;

  insert into public.class_lock_in(scope) values ('a:1'),('a:3'),('a:4')
    on conflict do nothing;
  perform 1 from public.class_lock_in where scope in ('a:1','a:3','a:4') order by scope for update;
  if exists(select from public.class_lock_in where scope in ('a:1','a:3','a:4') and phase not in ('setup','finished')) then
    return false;
  end if;

  foreach target in array array['a:1','a:3','a:4'] loop
    perform public.class_lock_in_event(target,'save',null,null,p_plan);
    insert into public.class_lock_in_drafts(scope,content) values (target,group_draft.content)
      on conflict(scope) do update set content=excluded.content,version=class_lock_in_drafts.version+1;
  end loop;
  return true;
end;
$$;
revoke all on function public.class_lock_in_publish_group(jsonb,integer) from public,anon,authenticated;
grant execute on function public.class_lock_in_publish_group(jsonb,integer) to service_role;
