"""Makes a large PDF for the memory test: 40 pages of text, and photos until it's about 20 MB.

Use: python scripts/make_pdf.py <file> [megabytes]
Everything in it is made up. The photos are noise, because noise can't be packed any smaller.
"""

import random
import sys

import pymupdf

PAGES = 40
SIDE = 1100
WORDS = (
    "method",
    "place",
    "keeps",
    "shortest",
    "until",
    "nothing",
    "changes",
    "looks",
    "each",
    "found",
    "way",
    "so far",
)


def photo(chance: random.Random) -> bytes:
    noise = pymupdf.Pixmap(pymupdf.csRGB, SIDE, SIDE, chance.randbytes(SIDE * SIDE * 3), False)  # type: ignore[no-untyped-call]
    return bytes(noise.tobytes("jpeg", jpg_quality=90))  # type: ignore[no-untyped-call]


def make(megabytes: float) -> bytes:
    chance = random.Random(13)  # noqa: S311
    room = megabytes * 1024 * 1024
    top, bottom = (50, 50, 545, 420), (150, 450, 450, 750)
    with pymupdf.open() as pdf:  # type: ignore[no-untyped-call]
        for number in range(PAGES):
            page = pdf.new_page()
            text = " ".join(chance.choice(WORDS) for _ in range(320))
            if page.insert_textbox(top, f"Page {number + 1}. {text}") < 0:
                raise ValueError("the text doesn't fit on its page, so PyMuPDF left it out")
            if room > 0:
                picture = photo(chance)
                room -= len(picture)
                page.insert_image(bottom, stream=picture)
        return bytes(pdf.tobytes())


if __name__ == "__main__":
    content = make(float(sys.argv[2]) if len(sys.argv) > 2 else 20)
    with open(sys.argv[1], "wb") as file:
        file.write(content)
    print(f"{len(content) / 1024 / 1024:.1f} MB")
