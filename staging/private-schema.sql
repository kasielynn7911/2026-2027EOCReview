-- Tomcat EOC staging schema. Deploy only to a SEPARATE authorized Supabase project.
-- Never use the Make It Click database for this standalone classroom workflow.
create schema if not exists tomcat_private;
create table if not exists tomcat_private.submissions (
  submission_id uuid primary key,
  student_code text not null check(student_code ~ '^[A-Z0-9-]{4,24}$'),
  block smallint not null check(block in (1,3,4)),
  review_day smallint not null check(review_day between 1 and 5),
  answers jsonb not null,
  score smallint not null check(score >= 0),
  total smallint not null check(total between 1 and 100),
  screen_departures integer not null default 0 check(screen_departures >= 0),
  standards jsonb not null default '[]'::jsonb,
  client_submitted_at timestamptz,
  received_at timestamptz not null default now(),
  constraint score_not_over_total check(score <= total),
  constraint answers_array check(jsonb_typeof(answers)='array'),
  constraint standards_array check(jsonb_typeof(standards)='array')
);
create index if not exists tomcat_submissions_block_day on tomcat_private.submissions (block,review_day,received_at desc);
-- No direct browser access; only a separate Edge Function may write.
revoke all on schema tomcat_private from public,anon,authenticated;
revoke all on all tables in schema tomcat_private from public,anon,authenticated;
alter table tomcat_private.submissions enable row level security;
-- A service-role Edge Function can insert after schema/input validation.
grant usage on schema tomcat_private to service_role;
grant insert,select on tomcat_private.submissions to service_role;
-- Teacher results must be returned by a distinct authenticated endpoint with
-- an explicit teacher authorization check, not by publishing this table.
