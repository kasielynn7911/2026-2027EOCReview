create function public.classroom_daily_delete_unstarted(p_scope text,p_kind text,p_day date,p_activity uuid)
returns boolean language plpgsql set search_path='' as $$
declare
  removed uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended(concat_ws(':','daily',p_scope,p_kind,p_day),0));
  delete from public.classroom_daily_checks a
    where a.scope=p_scope and a.kind=p_kind and a.day=p_day and a.id=p_activity and a.archived_at is null
      and not exists(select 1 from public.classroom_daily_responses r where r.activity=a.id)
    returning a.id into removed;
  return removed is not null;
end;
$$;
revoke all on function public.classroom_daily_delete_unstarted(text,text,date,uuid) from public,anon,authenticated;
grant execute on function public.classroom_daily_delete_unstarted(text,text,date,uuid) to service_role;
