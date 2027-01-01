"""Real Builders and the real Checker on known concepts, with a free model. On GitHub, in agents/, by live-run.yml:

uv run python ../scripts/live_run.py questions <run> <file> <concept>...
    Plays each run with its saved answers until somebody has a new question, and writes the open ones down.
    This runs AI-written code, in the sandbox, so its job has no key. It needs a Postgres in DATABASE_FOR_TESTS.
uv run python ../scripts/live_run.py ask <run> <file> <folder with the papers' texts> <most requests in all>
    Asks these questions and saves the answers. Nothing runs here.

Both take turns. What was saved is in tests/saved-answers/runs/<run>, and how it went in its summary.md.
"""

import asyncio
import json
import os
import re
import sys
from pathlib import Path

ROOT = Path(__file__).parents[1]
sys.path.insert(0, str(ROOT / "agents"))

from paperplay_agents.providers import Keys  # noqa: E402
from tests.live import RUNS, ask, questions, save  # noqa: E402


def main(command: str, run: str, file: Path, *rest: str) -> None:
    if not re.fullmatch(r"day\d+-[a-z0-9-]+", run):
        raise SystemExit("The run needs a name such as day25-free-1.")
    folder = RUNS / run
    if command == "ask":
        # A model without a good answer isn't a failed run, so nobody gets a mail for it
        open_ones = json.loads(file.read_text("utf-8"))
        answered = asyncio.run(ask(folder, open_ones, Path(rest[0]), int(rest[1]), Keys.from_environment()))
        tell("answered", answered)
        return
    # Only here, because the job with the key has no database
    from tests.postgres import an_empty_database

    with an_empty_database() as url:
        open_ones = asyncio.run(questions(url, folder, list(rest)))
    save(file, json.dumps(open_ones))
    tell("open", len(open_ones))


def tell(name: str, number: int) -> None:
    """So that the workflow knows if another turn makes sense."""
    if out := os.environ.get("GITHUB_OUTPUT"):
        with Path(out).open("a", encoding="utf-8") as outputs:
            outputs.write(f"{name}={number}\n")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2], Path(sys.argv[3]), *sys.argv[4:])
