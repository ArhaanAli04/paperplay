-- When Cloudflare's store had the visual. Nothing, as long as it hasn't
alter table visuals add column stored_at timestamptz;
-- Those from before this step had a name that wasn't their own, so there's nothing to save
update visuals set stored_at = saved_at;
create index visuals_not_stored on visuals (saved_at) where stored_at is null;
