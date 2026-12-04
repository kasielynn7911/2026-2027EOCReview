create function public.classroom_campaign_step(
  p_scope text,p_game text,p_player uuid,p_name text,p_action text,p_level integer,p_data jsonb
) returns jsonb language plpgsql set search_path='' as $$
declare
  completed integer;
  denied boolean;
begin
  select coalesce(bool_or((r.game=p_game and (r.locked or r.paused)) or
    (r.game='*' and r.only_game is not null and r.only_game<>p_game)), false) into denied
    from public.classroom_game_rules r where r.scope=p_scope;
  if denied or exists(select from public.tomcat_winter_classes c
      where p_scope='a:'||c.block and c.state->'gamesLocked'='true'::jsonb)
    or exists(select from public.classroom_game_players p
      where p.scope=p_scope and p.game=p_game and p.player=p_player and p.frozen) then
    return jsonb_build_object('blocked',true);
  end if;

  if p_action='complete' then
    -- Update the same player row before checking progress to serialize simultaneous submissions.
    insert into public.classroom_game_players(scope,game,player,name) values(p_scope,p_game,p_player,p_name)
      on conflict(scope,game,player) do update set touched=clock_timestamp(),name=excluded.name;
    if exists(select from public.classroom_game_players p
        where p.scope=p_scope and p.game=p_game and p.player=p_player and p.frozen) then
      return jsonb_build_object('blocked',true);
    end if;
  end if;
  select count(*)::integer into completed from public.classroom_game_answers a
    where a.scope=p_scope and a.game=p_game and a.player=p_player and a.attempt like 'campaign:%';

  if p_action='complete' and p_level between 1 and 200 and p_level=completed+1 then
    insert into public.classroom_game_answers(scope,game,player,attempt,prompt,response,expected,explanation,standard,correct)
    values(p_scope,p_game,p_player,'campaign:'||p_level,p_data->>'prompt',p_data->>'response',
      p_data->>'expected',coalesce(p_data->>'explanation',''),p_data->>'standard',
      case when p_level<=150 then true end);
    completed:=completed+1;
  end if;

  return jsonb_build_object('completed',completed);
end;
$$;
revoke all on function public.classroom_campaign_step(text,text,uuid,text,text,integer,jsonb) from public,anon,authenticated;
grant execute on function public.classroom_campaign_step(text,text,uuid,text,text,integer,jsonb) to service_role;

create function public.archive_classroom_campaign() returns trigger
language plpgsql set search_path='' as $$
declare
  class_scope text:='a:'||new.block;
  items jsonb;
begin
  select coalesce(jsonb_agg(to_jsonb(a)||jsonb_build_object('name',p.name)),'[]') into items
  from public.classroom_game_answers a join public.classroom_game_players p using(scope,game,player)
  where a.scope=class_scope and a.attempt like 'campaign:%';
  new.snapshot:=new.snapshot||jsonb_build_object('classroom_campaign_answers',items);
  new.counts:=new.counts||jsonb_build_object('classroom_campaign_answers',jsonb_array_length(items));
  delete from public.classroom_game_answers where scope=class_scope and attempt like 'campaign:%';
  return new;
end;
$$;
revoke all on function public.archive_classroom_campaign() from public,anon,authenticated;
create trigger archive_classroom_campaign before insert on public.tomcat_class_archives
for each row execute function public.archive_classroom_campaign();
