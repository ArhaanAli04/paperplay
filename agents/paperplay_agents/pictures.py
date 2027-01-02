"""Pictures of a visual without a browser: the player writes SVG, and resvg turns it into PNG.

The player is the same code that draws in the app, so the Reviewer sees what the owner sees. It runs in a small Node
process that ends after each question, because Python and Node together have to fit in 512 MB.
"""

import asyncio
import json
import re
from collections.abc import Sequence
from typing import Any, Literal, NamedTuple

import resvg_py

from paperplay_agents.nodes import ROOT, node, small

FONTS = [str(ROOT / "player" / "font" / f"Inter-{name}.otf") for name in ("Regular", "SemiBold")]
PLAYER = (*small(128), str(ROOT / "player" / "server" / "draw.ts"))
# Draws nothing, and only says what wouldn't fit
TRIES = (*small(128), str(ROOT / "player" / "server" / "try.ts"))
# Compares every picture with the record
REVIEWS = (*small(128), str(ROOT / "player" / "server" / "review.ts"))
# The free server has a tenth of a processor, and there Node needs some seconds only to start
LONGEST = 180


type Size = Literal["phone", "laptop"]
type Theme = Literal["light", "dark"]
# Around and between the pictures of a sheet
GAP = 40


class Wanted(NamedTuple):
    """One picture. The app has the same two sizes and the same two themes."""

    step: int
    size: Size
    theme: Theme = "light"


class Compared(NamedTuple):
    """What the plain checks found, in sentences that name the size, the step and what's wrong."""

    mistakes: list[str]
    # One for each approach, step and size
    pictures: int


class NoPicture(Exception):
    """The player couldn't draw it. Says why in plain sentences."""


async def pictures(
    plan: dict[str, Any], approaches: list[dict[str, Any]], wanted: Sequence[Wanted], scale: float = 2
) -> list[bytes]:
    """PNG files in the order of the question. An approach is a name and its step record, both already checked."""
    return [await as_png(svg) for svg in await drawings(plan, approaches, wanted, scale)]


async def drawings(
    plan: dict[str, Any], approaches: list[dict[str, Any]], wanted: Sequence[Wanted], scale: float = 2
) -> list[str]:
    """The same, as SVG files."""
    question = {
        "plan": plan,
        "approaches": approaches,
        "pictures": [one._asdict() for one in wanted],
        "scale": scale,
    }
    return await _drawn(json.dumps(question))


def sheet(rows: Sequence[Sequence[str]]) -> str:
    """Several pictures in one, row by row, each as large as it is by itself."""
    placed, width, top = [], 0.0, float(GAP)
    for row in rows:
        left, high = float(GAP), 0.0
        for svg in row:
            wide, tall = (float(re.findall(rf'^<svg[^>]* {way}="([\d.]+)"', svg)[0]) for way in ("width", "height"))
            placed.append(svg.replace("<svg ", f'<svg x="{left:g}" y="{top:g}" ', 1))
            left, high = left + wide + GAP, max(high, tall)
        width, top = max(width, left), top + high + GAP
    return f'<svg xmlns="http://www.w3.org/2000/svg" width="{width:g}" height="{top:g}">{"".join(placed)}</svg>'


async def as_png(svg: str) -> bytes:
    return await asyncio.to_thread(png, svg)


async def problems(plan: dict[str, Any], approaches: list[dict[str, Any]]) -> list[str]:
    """Tries a plan at every step, on the phone and on the laptop, and says everything that doesn't fit.

    The plan and the records have to be checked before, each by itself and together.
    """
    said: list[str] = json.loads(await _asked(TRIES, json.dumps({"plan": plan, "approaches": approaches})))
    return said


async def compared(plan: dict[str, Any], approaches: list[dict[str, Any]]) -> Compared:
    """Draws every step on the phone and on the laptop, and compares it with what the code recorded. Asks no model.

    The plan and the records have to be checked before, each by itself and together.
    """
    said = json.loads(await _asked(REVIEWS, json.dumps({"plan": plan, "approaches": approaches})))
    return Compared(said["mistakes"], said["compared"])


async def _drawn(question: str) -> list[str]:
    said = json.loads(await _asked(PLAYER, question))
    if not said["ok"]:
        raise NoPicture(" ".join(said["problems"]))
    return [str(svg) for svg in said["svgs"]]


async def _asked(program: Sequence[str], question: str) -> str:
    async with node(*program) as player:
        try:
            async with asyncio.timeout(LONGEST):
                answer, trouble = await player.communicate(question.encode())
        except TimeoutError:
            raise NoPicture(f"The player needed more than {LONGEST} seconds.") from None
        if player.returncode != 0:
            raise NoPicture(f"The player stopped: {trouble.decode(errors='replace')[-500:]}")
    return answer.decode()


def png(svg: str) -> bytes:
    """Only with our own font files, so that a picture looks the same on every machine."""
    return bytes(resvg_py.svg_to_bytes(svg_string=svg, font_files=FONTS, skip_system_fonts=True))
