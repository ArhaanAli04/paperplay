-- What a run needs to go on after a pause. See runs.py.

alter table runs
  -- What the app shows beside the stage: a number, what it counts, and one sentence. Only for the eyes: no step reads it
  add column progress jsonb not null default '{}',
  -- The server that works on it, and until when it counts as alive without saying so again
  add column held_by uuid,
  add column held_until timestamptz,
  -- How often a server went away without a word during the stage it's in
  add column lost smallint not null default 0;
