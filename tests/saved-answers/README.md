# Saved answers

What a model said, or could have said, saved so that tests are free and always give the same result. The ones in `trial/` are made up by hand.

The ones in `checker/` are real answers of the free model from a live test, one file for each request, in their order. They hold AI-written code, so only run them in the sandbox. `asked` says for which wording of the question they were given, and `quotes` are the sentences that the answer copied from the paper. `scripts/live_checker.py` makes them.

The ones in `runs/` are whole runs of real Builders and the real Checker, one folder for each live run, with `summary.md` and a line for every request in `requests.jsonl`. `scripts/live_run.py` makes them, and `agents/tests/test_live.py` plays them again.

The ones in `artist/` are drawing plans of the free model for the three trial concepts, with what was found in each. They come from `live.yml`, and `agents/tests/test_artist.py` checks that they're still judged the same.

The ones in `builder/` are real programs of the free model from Day 5, one for each approach. They hold AI-written code too.
