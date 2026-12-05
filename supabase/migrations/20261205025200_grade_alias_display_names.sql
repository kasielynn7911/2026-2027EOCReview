alter table public.teacher_grade_aliases
  alter column student drop not null,
  add column display_name text,
  add constraint grade_alias_target check (
    (student is not null and display_name is null) or
    (student is null and display_name = btrim(display_name) and char_length(display_name) between 1 and 80
      and display_name is not null)
  );
