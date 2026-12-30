import asyncio

import pymupdf
import pytest
from server_pictures import CASES, FOLDER, draw, known, name

from paperplay_agents import pictures
from paperplay_agents.pictures import NoPicture, Wanted


def dots(png: bytes) -> tuple[int, int, bytes]:
    picture = pymupdf.Pixmap(png)  # type: ignore[no-untyped-call]
    return picture.width, picture.height, bytes(picture.samples)


@pytest.mark.parametrize(("concept", "one"), CASES, ids=[name(*case) for case in CASES])
def test_the_server_still_draws_its_saved_pictures(concept: str, one: Wanted) -> None:
    now, saved = dots(asyncio.run(draw(concept, one))), dots((FOLDER / name(concept, one)).read_bytes())
    assert now[:2] == saved[:2]
    # Another processor may round a dot at an edge differently
    changed = sum(abs(a - b) > 8 for a, b in zip(now[2], saved[2], strict=True))
    assert changed < len(now[2]) / 10_000


def test_several_pictures_come_in_the_order_of_the_question() -> None:
    plan, shown = known("route")
    wanted = [Wanted(1, "phone"), Wanted(1, "laptop"), Wanted(10, "phone", "dark")]
    made = asyncio.run(pictures.pictures(plan, shown, wanted, 1))
    assert [dots(one)[0] for one in made] == [358, 1302, 358]
    assert len(set(made)) == 3


def test_a_picture_without_room_says_why() -> None:
    plan, shown = known("route")
    wordy = plan | {
        "parts": [
            part | {"label": "a name that is far too long for any picture {name}"} if "label" in part else part
            for part in plan["parts"]
        ]
    }
    with pytest.raises(NoPicture, match="phone"):
        asyncio.run(pictures.pictures(wordy, shown, [Wanted(1, "phone")]))


def test_a_player_that_breaks_or_hangs_is_no_silence(monkeypatch: pytest.MonkeyPatch) -> None:
    plan, shown = known("route")
    monkeypatch.setattr(pictures, "NODE", ("node", "-e", "throw new Error('broken on purpose')"))
    with pytest.raises(NoPicture, match="broken on purpose"):
        asyncio.run(pictures.pictures(plan, shown, [Wanted(1, "phone")]))
    monkeypatch.setattr(pictures, "NODE", ("node", "-e", "setTimeout(() => {}, 60000)"))
    monkeypatch.setattr(pictures, "LONGEST", 0.3)
    with pytest.raises(NoPicture, match="more than"):
        asyncio.run(pictures.pictures(plan, shown, [Wanted(1, "phone")]))


def test_the_player_gets_none_of_the_servers_keys(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("MADE_UP_KEY", "made up")
    script = "process.stdout.write(JSON.stringify({ok: false, problems: Object.keys(process.env)}))"
    monkeypatch.setattr(pictures, "NODE", ("node", "-e", script))
    plan, shown = known("route")
    with pytest.raises(NoPicture) as said:
        asyncio.run(pictures.pictures(plan, shown, [Wanted(1, "phone")]))
    assert "MADE_UP_KEY" not in str(said.value)
