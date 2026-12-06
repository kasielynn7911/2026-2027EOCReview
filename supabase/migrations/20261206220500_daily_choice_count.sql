alter table public.classroom_daily_checks
  drop constraint classroom_daily_checks_answer_check,
  drop constraint classroom_daily_checks_check,
  add constraint classroom_daily_checks_choice_count check (
    (kind='video' and video is not null and jsonb_array_length(checkpoints)>0 and answer is null)
    or (kind<>'video' and video is null and cardinality(choices) between 2 and 8
      and answer is not null and answer>=0 and answer<cardinality(choices))
  );
alter table public.classroom_daily_responses
  drop constraint classroom_daily_responses_choice_check,
  add constraint classroom_daily_responses_choice_check check (choice between 0 and 7);
