-- What was wrong with a version, in a form that the app can show. "complaint" stays for the agent that has to mend it.

-- Of code: the rule that it broke, what was expected and what came, and which of its examples went wrong, counted from 0.
-- Of a drawing: who sent it back, and why in a sentence or two
alter table attempts add column fault jsonb not null default '{}';
