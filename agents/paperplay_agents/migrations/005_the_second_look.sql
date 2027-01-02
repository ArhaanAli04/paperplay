-- What the AI saw in the pictures of a drawing, and runs whose drawing is tried again.

-- Kept before anybody judges it, so that a server that goes away doesn't have to ask for it again
alter table attempts add column seen jsonb;

alter table runs
  -- When the owner last said “Try the drawing again”. From then on, its AI requests are counted anew
  add column redrawn_at timestamptz,
  -- How many drawing plans there were at that moment. The next three tries come after them
  add column drawn smallint not null default 0;

-- It stopped, and everybody who is still in it passed the tests, which has to be at least one. So only the drawing is missing
create function can_redraw(run runs) returns boolean language sql stable as $$
  select run.stage = 'stopped' and coalesce(bool_and(dropped <> '' or coalesce(newest.passed, false)) and bool_or(dropped = ''), false)
  from approaches left join lateral (
    select passed from attempts where approach_id = approaches.id and kind = 'code' order by number desc limit 1
  ) as newest on true
  where approaches.run_id = run.id and kept
$$;
