"""Pictures of a visual without a browser: the player writes SVG, and resvg turns it into PNG.

The player is the same code that draws in the app, so the Reviewer sees what the owner sees. It runs in a small Node
process that ends after each question, because Python and Node together have to fit in 512 MB.
"""

import asyncio
import json
import os
from collections.abc import Sequence
from pathlib import Path
from typing import Any, Literal, NamedTuple

import resvg_py

ROOT = Path(__file__).resolve().parents[2]
FONTS = [str(ROOT / "player" / "font" / f"Inter-{name}.otf") for name in ("Regular", "SemiBold")]
# With little memory to begin with, Node cleans up more often. That costs hardly any time and saves about 13 MB
NODE = ("node", "--max-semi-space-size=1", "--max-old-space-size=128", str(ROOT / "player" / "server" / "draw.ts"))
# The free server has a tenth of a processor, and there Node needs some seconds only to start
LONGEST = 180


class Wanted(NamedTuple):
    """One picture. The app has the same two sizes and the same two themes."""

    step: int
    size: Literal["phone", "laptop"]
    theme: Literal["light", "dark"] = "light"


class NoPicture(Exception):
    """The player couldn't draw it. Says why in plain sentences."""


one_at_a_time = asyncio.Semaphore(1)


async def pictures(
    plan: dict[str, Any], approaches: list[dict[str, Any]], wanted: Sequence[Wanted], scale: float = 2
) -> list[bytes]:
    """PNG files in the order of the question. An approach is a name and its step record, both already checked."""
    question = {
        "plan": plan,
        "approaches": approaches,
        "pictures": [one._asdict() for one in wanted],
        "scale": scale,
    }
    async with one_at_a_time:
        svgs = await _drawn(json.dumps(question))
        return [await asyncio.to_thread(png, svg) for svg in svgs]


async def _drawn(question: str) -> list[str]:
    # Node only draws, so it gets none of the server's keys
    node = await asyncio.create_subprocess_exec(
        *NODE,
        stdin=asyncio.subprocess.PIPE,
        stdout=asyncio.subprocess.PIPE,
        stderr=asyncio.subprocess.PIPE,
        env={"PATH": os.environ.get("PATH", "")},
    )
    try:
        async with asyncio.timeout(LONGEST):
            answer, trouble = await node.communicate(question.encode())
    except TimeoutError:
        raise NoPicture(f"The player needed more than {LONGEST} seconds.") from None
    finally:
        if node.returncode is None:
            node.kill()
            await node.wait()
    if node.returncode != 0:
        raise NoPicture(f"The player stopped: {trouble.decode(errors='replace')[-500:]}")
    said = json.loads(answer)
    if not said["ok"]:
        raise NoPicture(" ".join(said["problems"]))
    return [str(svg) for svg in said["svgs"]]


def png(svg: str) -> bytes:
    """Only with our own font files, so that a picture looks the same on every machine."""
    return bytes(resvg_py.svg_to_bytes(svg_string=svg, font_files=FONTS, skip_system_fonts=True))
