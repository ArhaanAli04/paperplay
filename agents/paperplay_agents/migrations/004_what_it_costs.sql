-- What the owner allows Haiku to cost, and runs that wait for the free requests of the next day.

create table spending (
  -- There is only this one row
  the_only boolean primary key default true check (the_only),
  -- The switch. Off means that no paid request goes out, whatever the limit says
  paid boolean not null default false,
  -- The most that Haiku may cost in one month. Nothing until the owner has chosen it
  rupees_a_month integer check (rupees_a_month between 1 and 500),
  changed_at timestamptz not null default now(),
  check (not paid or rupees_a_month is not null)
);
insert into spending default values;

-- Until then nobody goes on with it, because there are no free requests left
alter table runs add column waits_until timestamptz;
create index ai_requests_of_run on ai_requests (run);
