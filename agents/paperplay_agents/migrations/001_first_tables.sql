-- The six tables. What each one holds stands in PLAN.md, part 5.
-- A step that has run is never changed. Write a new one instead.

create table runs (
  id uuid primary key,
  -- What was typed, or the title of an uploaded paper
  concept text not null check (length(concept) between 1 and 300),
  -- Nothing until the Decider has chosen
  mode text check (mode in ('compare', 'explain')),
  stage text not null default 'finding' check (stage in (
    'finding', 'deciding', 'waiting_for_you', 'building', 'checking', 'drawing', 'reviewing', 'ready', 'stopped'
  )),
  reason text not null default '',
  started_at timestamptz not null default now(),
  changed_at timestamptz not null default now(),
  -- A stopped run always says why, and no other one does
  check ((stage = 'stopped') = (reason <> ''))
);
-- For the list of unfinished runs
create index runs_unfinished on runs (started_at) where stage not in ('ready', 'stopped');

-- Only what describes a paper, never its text or its PDF
create table papers (
  id uuid primary key,
  run_id uuid not null references runs on delete cascade,
  title text not null,
  authors text[] not null default '{}',
  year smallint,
  link text not null check (link = '' or link like 'https://%'),
  found_in text not null check (found_in in ('arxiv', 'openalex', 'upload', 'known'))
);
create index papers_of_run on papers (run_id);

create table approaches (
  id uuid primary key,
  run_id uuid not null references runs on delete cascade,
  -- Its name inside the visual, such as a-star
  slug text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null,
  line text not null,
  paper_id uuid references papers on delete set null,
  -- Nothing until the owner has looked at it
  kept boolean,
  unique (run_id, slug)
);

-- Every version of code or of a drawing plan, with the complaint that it got
create table attempts (
  id uuid primary key,
  run_id uuid not null references runs on delete cascade,
  -- One drawing plan is for all approaches together
  approach_id uuid references approaches on delete cascade,
  kind text not null check (kind in ('code', 'drawing')),
  number smallint not null check (number >= 1),
  content text not null,
  complaint text not null default '',
  at timestamptz not null default now(),
  check ((kind = 'code') = (approach_id is not null)),
  unique nulls not distinct (run_id, kind, approach_id, number)
);
create index attempts_of_approach on attempts (approach_id);

-- The visual itself is in Cloudflare's store, under this id
create table visuals (
  id text primary key,
  run_id uuid references runs on delete set null,
  saved_at timestamptz not null default now()
);
create index visuals_of_run on visuals (run_id);

-- One row for each request to a model, without any of its text. It isn't tied to a run, because money that was spent
-- still counts after the run is deleted
create table ai_requests (
  id uuid primary key,
  at timestamptz not null,
  run text not null,
  job text not null,
  model text not null,
  result text not null,
  seconds real not null,
  tokens_in integer not null,
  tokens_out integer not null,
  rupees numeric(12, 4) not null check (rupees >= 0),
  trouble text not null default ''
);
create index ai_requests_by_time on ai_requests (at);
