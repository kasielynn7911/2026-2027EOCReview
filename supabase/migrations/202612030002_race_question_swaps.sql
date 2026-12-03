alter table public.tomcat_race_players add column if not exists question_swaps jsonb not null default '{}'::jsonb;
create or replace function public.tomcat_swap_race_question(p_player uuid,p_turn integer,p_departure text)
returns jsonb language plpgsql set search_path=public as $$
declare swaps jsonb; prior jsonb; entry jsonb;
begin
  select question_swaps into swaps from tomcat_race_players where id=p_player for update;
  if swaps is null then return null; end if;
  prior := swaps -> p_turn::text;
  if prior is not null and (prior->'ids') ? p_departure then return prior; end if;
  if exists(select 1 from tomcat_race_attempts where player_id=p_player and turn=p_turn) then return prior; end if;
  entry := jsonb_build_object('id',p_departure,
    'number',coalesce((prior->>'number')::integer,0)+1,
    'ids',(coalesce(prior->'ids','[]'::jsonb)||jsonb_build_array(p_departure)));
  update tomcat_race_players set question_swaps=jsonb_set(swaps,array[p_turn::text],entry) where id=p_player;
  delete from tomcat_timed_race_drafts where player_id=p_player and round=p_turn;
  return entry;
end;
$$;
revoke all on function public.tomcat_swap_race_question(uuid,integer,text) from public, anon, authenticated;
grant execute on function public.tomcat_swap_race_question(uuid,integer,text) to service_role;
