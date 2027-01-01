-- What the Builders and the Checker write down between two tries.

alter table approaches
  -- What it has to do, as in task.py. The Builder and the Checker both get exactly this
  add column task jsonb,
  -- Which version of its code is being written, or was written last
  add column trying integer not null default 0,
  -- Why it's out of the run, in a sentence for people. Empty while it's in
  add column dropped text not null default '',
  -- The Checker's tests and what it knows about them, so that it never has to write them again
  add column checker jsonb;

alter table attempts
  -- What the program recorded for the example that people see
  add column record jsonb,
  -- What the paper leaves open, and what the Builder chose
  add column unclear jsonb not null default '[]',
  -- How many examples it was tested with so far
  add column tested integer not null default 0,
  -- Nothing until the Checker is done with it
  add column passed boolean;
