alter table public.classroom_daily_checks drop constraint classroom_daily_checks_check1;
alter table public.classroom_daily_checks add constraint classroom_daily_checks_time_limit
  check (time_limit_seconds is null or
    (kind in ('bellwork','exit-ticket') and time_limit_seconds between 60 and
      case when kind='exit-ticket' then 180 else 420 end and time_limit_seconds%60=0));
