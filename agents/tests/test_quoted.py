"""Long papers are cut to the parts that say how the method works."""

from paperplay_agents.quoted import LEFT_OUT, Source, shorten, tokens

FILLER = "People have written a lot about this, and most of it is well known by now. " * 40
HEART = "Algorithm 1. The flamingo rule: take the nearest bird first, and stop at the lake. " * 5


def test_a_short_paper_stays_as_it_is() -> None:
    assert shorten(Source("p", "Short."), 100) == "Short."


def test_the_beginning_and_the_parts_with_the_wanted_words_stay() -> None:
    parts = ["Abstract. This paper is about birds.", *[FILLER] * 20, HEART, *[FILLER] * 20, "References. " + FILLER]
    text = "\n\n".join(parts)
    kept = shorten(Source("p", text, ("flamingo",)), 6_000)
    assert tokens(kept) <= 6_000 < tokens(text) / 5
    assert kept.startswith("Abstract. This paper is about birds.")
    assert HEART.strip() in kept
    assert LEFT_OUT in kept
    # In the order of the paper, and nothing twice
    pieces = [piece for piece in kept.split(LEFT_OUT) if piece]
    places = [text.find(piece) for piece in pieces]
    assert -1 not in places
    assert places == sorted(places)


def test_without_any_wanted_word_it_looks_for_the_method() -> None:
    text = "\n\n".join(["Abstract.", *[FILLER] * 30, HEART, *[FILLER] * 30])
    assert "The flamingo rule" in shorten(Source("p", text), 5_000)


def test_even_a_paper_without_any_gap_is_cut() -> None:
    for letter in ("x", "é", "\U0001d6fc"):
        kept = shorten(Source("p", letter * 100_000), 3_000)
        assert 0 < tokens(kept) <= 3_000


def test_no_room_means_nothing() -> None:
    assert tokens(shorten(Source("p", FILLER), 0)) <= tokens(LEFT_OUT)
