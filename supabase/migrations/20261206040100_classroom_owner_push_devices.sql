alter table public.classroom_hall_pass_push_subscriptions
  add column owner_device boolean not null default false;
