create table public.classroom_agenda (
  scope text not null,
  day date not null,
  title text not null check (char_length(title) between 1 and 120),
  prompt text not null check (char_length(prompt) <= 12000),
  assets jsonb not null default '[]'::jsonb check (
    jsonb_typeof(assets) = 'array' and jsonb_array_length(assets) <= 10
  ),
  primary key (scope, day)
);

alter table public.classroom_agenda enable row level security;
revoke all on public.classroom_agenda from public, anon, authenticated;
grant select, insert, update, delete on public.classroom_agenda to service_role;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('classroom-agenda-files', 'classroom-agenda-files', false, 52428800,
  array['application/octet-stream', 'video/mp4', 'video/webm']);
