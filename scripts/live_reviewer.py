"""Shows a real model pictures of good and of unclear drawings, on GitHub. In agents/, and started by live.yml:

uv run python ../scripts/live_reviewer.py <most requests> <folder with the papers' texts>

What to do is in .github/ask/live.json, beside "requests":
    "models"    which models look. With 0 requests, it only lists the free models that can see, and asks nobody
    "drawings"  the names in agents/tests/unclear.py, or "all"
    "compare"   true: what was seen is compared with the papers too, which is one more request for each drawing
"""

import asyncio
import json
import sys
import urllib.request
from pathlib import Path
from typing import Any

ROOT = Path(__file__).parents[1]
sys.path.insert(0, str(ROOT / "agents"))

from paperplay_agents.models import FREE, Ceilings, Models, Outside, Shared, Stopped  # noqa: E402
from paperplay_agents.providers import OPENROUTER, Keys, Model  # noqa: E402
from paperplay_agents.request_log import FileLog  # noqa: E402
from tests.reviewer_live import compared_with, looked_at  # noqa: E402
from tests.saved import approved_of, paper_of  # noqa: E402
from tests.unclear import DRAWINGS  # noqa: E402


def models_that_see() -> list[dict[str, Any]]:
    """OpenRouter's list is open to everybody, and looking at it counts as no request to a model."""
    with urllib.request.urlopen(f"{OPENROUTER}/models", timeout=30) as answer:  # noqa: S310 - a fixed https address
        every = json.load(answer)["data"]
    free = [one for one in every if all(float(price) == 0 for price in one["pricing"].values())]
    return [one for one in free if "image" in one["architecture"]["input_modalities"]]


async def look_at_all(order: dict[str, Any], most: int, texts: Path) -> None:
    log, keys = FileLog(ROOT / "out" / "live.jsonl"), Keys.from_environment()
    names = list(DRAWINGS) if order["drawings"] == "all" else order["drawings"]
    left, shared = most, Shared()
    for id, pictures in order["models"].items():
        eyes = Model(id, pictures=pictures)
        for name in names:
            # One model looks, and the one for texts compares. Neither of them is replaced by another
            sees, reads = (
                Models("live", keys, log, Ceilings(concept=left), Outside(), only=one, shared=shared)
                for one in (eyes, FREE)
            )
            drawing = DRAWINGS[name]()
            print(f"\n== {id}: {name}. {drawing.wrong or 'This one is good.'}")
            try:
                print(json.dumps(await looked_at(name, sees, id, pictures), ensure_ascii=False, indent=2))
                left -= sees.requests
                if order["compare"]:
                    tasks = [task for task, _ in approved_of(drawing.concept)]
                    papers = [paper_of(drawing.concept, task.approach, texts) for task in tasks]
                    reads.ceilings = Ceilings(concept=left)
                    said = await compared_with(name, reads, id, papers)
                    left -= reads.requests
                    print(f"-> {'UNCLEAR: ' + said if said else 'CLEAR'}")
            except Stopped as stopped:
                left -= sees.requests + reads.requests
                print(stopped.says)
                if stopped.why in {"day", "concept"}:
                    print(f"\n{most - left} requests of {most}")
                    return
                if stopped.why == "unreachable":
                    # The next drawings wouldn't reach it either
                    break
    print(f"\n{most - left} requests of {most}")


def main() -> None:
    order = json.loads((ROOT / ".github" / "ask" / "live.json").read_text("utf-8"))
    for one in models_that_see():
        size = one.get("context_length")
        print(one["id"], size, one["architecture"]["input_modalities"], one.get("top_provider"), one.get("created"))
    if int(sys.argv[1]) > 0:
        asyncio.run(look_at_all(order, int(sys.argv[1]), Path(sys.argv[2])))


if __name__ == "__main__":
    main()
