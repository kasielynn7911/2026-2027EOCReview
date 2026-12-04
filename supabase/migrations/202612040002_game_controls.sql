create table public.classroom_game_rules (
 scope text not null, game text not null, locked boolean not null default false,
 paused boolean not null default false, only_game text,
 primary key (scope,game)
);
create table public.classroom_game_players (
 scope text not null, game text not null, player uuid not null, name text not null,
 frozen boolean not null default false, touched timestamptz not null default now(),
 primary key (scope,game,player)
);
create table public.classroom_game_answers (
 scope text not null, game text not null, player uuid not null, attempt text not null,
 prompt text not null, response text not null, expected text not null default '',
 explanation text not null default '', standard text not null default '', correct boolean,
 created_at timestamptz not null default now(),
 primary key (scope,game,player,attempt),
 foreign key (scope,game,player) references public.classroom_game_players on delete cascade
);
create index classroom_game_feed on public.classroom_game_answers(scope,game,created_at desc);
alter table public.classroom_game_rules enable row level security;
alter table public.classroom_game_players enable row level security;
alter table public.classroom_game_answers enable row level security;
revoke all on public.classroom_game_rules,public.classroom_game_players,public.classroom_game_answers from anon,authenticated;
grant select,insert,update,delete on public.classroom_game_rules,public.classroom_game_players,public.classroom_game_answers to service_role;

create function public.classroom_game_rule(p_scope text,p_game text,p_control text,p_value boolean)
returns void language plpgsql set search_path='' as $$
begin
  if p_control = 'only' then
    insert into public.classroom_game_rules(scope,game,only_game) values(p_scope,'*',case when p_value then p_game end)
    on conflict (scope,game) do update set only_game=excluded.only_game;
    if p_value then
      update public.classroom_game_rules set locked=false where scope=p_scope and game=p_game;
    end if;
  elsif p_control = 'locked' then
    insert into public.classroom_game_rules(scope,game,locked) values(p_scope,p_game,p_value)
    on conflict (scope,game) do update set locked=excluded.locked;
  elsif p_control = 'paused' then
    insert into public.classroom_game_rules(scope,game,paused) values(p_scope,p_game,p_value)
    on conflict (scope,game) do update set paused=excluded.paused;
  end if;
end $$;
revoke all on function public.classroom_game_rule(text,text,text,boolean) from public,anon,authenticated;
grant execute on function public.classroom_game_rule(text,text,text,boolean) to service_role;

create function public.classroom_game_scores(p_scope text,p_game text)
returns table(player uuid,name text,frozen boolean,touched timestamptz,answered bigint,correct bigint,review bigint)
language sql stable set search_path='' as $$
  select p.player,p.name,p.frozen,p.touched,count(a.attempt),count(*) filter(where a.correct),
    count(*) filter(where a.explanation <> '')
  from public.classroom_game_players p
  left join public.classroom_game_answers a on (a.scope,a.game,a.player)=(p.scope,p.game,p.player)
  where p.scope=p_scope and p.game=p_game
  group by p.player,p.name,p.frozen,p.touched
  order by max(p.touched) desc
  limit 200
$$;
revoke all on function public.classroom_game_scores(text,text) from public,anon,authenticated;
grant execute on function public.classroom_game_scores(text,text) to service_role;
