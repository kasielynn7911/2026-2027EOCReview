create table public.tomcat_student_accounts (
  id uuid primary key default gen_random_uuid(),
  block smallint not null check (block in (1,3,4,5)),
  username text not null check (username ~ '^[a-z0-9_.-]{3,24}$'),
  first_name text not null,
  salt text not null,
  password_hash text not null,
  temporary_until timestamptz,
  credential_version integer not null default 0,
  unique (block, username)
);
create table public.tomcat_student_sessions (
  digest text primary key,
  account_id uuid not null references public.tomcat_student_accounts on delete cascade,
  credential_version integer not null,
  expires_at timestamptz not null
);
create index tomcat_student_sessions_expiry on public.tomcat_student_sessions(expires_at);
create table public.tomcat_student_progress (
  account_id uuid not null references public.tomcat_student_accounts on delete cascade,
  slot text not null,
  value text,
  revision integer not null default 1,
  primary key(account_id,slot)
);
create table public.tomcat_student_throttle (
  key text primary key,
  until_at timestamptz not null,
  attempts integer not null
);
alter table public.tomcat_student_accounts enable row level security;
alter table public.tomcat_student_sessions enable row level security;
alter table public.tomcat_student_progress enable row level security;
alter table public.tomcat_student_throttle enable row level security;
revoke all on public.tomcat_student_accounts,public.tomcat_student_sessions,public.tomcat_student_progress,public.tomcat_student_throttle from anon, authenticated;

create function public.tomcat_student_count(p_key text, p_cap integer)
returns boolean language sql set search_path = public as $$
  insert into tomcat_student_throttle as limits (key,until_at,attempts)
  values (p_key,now()+interval '5 minutes',1)
  on conflict (key) do update set
    attempts=case when limits.until_at>now() then least(limits.attempts+1,p_cap+1) else 1 end,
    until_at=case when limits.until_at>now() then limits.until_at else now()+interval '5 minutes' end
  returning attempts<=p_cap;
$$;
revoke all on function public.tomcat_student_count(text,integer) from public, anon, authenticated;
grant execute on function public.tomcat_student_count(text,integer) to service_role;

create function public.tomcat_student_save(p_id uuid,p_credential integer,p_slot text,p_revision integer,p_value text)
returns setof public.tomcat_student_progress language plpgsql set search_path = public as $$
begin
  if not exists(select 1 from tomcat_student_accounts where id=p_id and credential_version=p_credential for share) then
    return;
  end if;
  if p_revision=0 then
    return query insert into tomcat_student_progress(account_id,slot,value)
      values (p_id,p_slot,p_value)
      on conflict (account_id,slot) do nothing
      returning *;
  else
    return query update tomcat_student_progress
      set value=p_value,revision=revision+1
      where account_id=p_id and slot=p_slot and revision=p_revision
      returning *;
  end if;
end;
$$;
revoke all on function public.tomcat_student_save(uuid,integer,text,integer,text) from public, anon, authenticated;
grant execute on function public.tomcat_student_save(uuid,integer,text,integer,text) to service_role;
