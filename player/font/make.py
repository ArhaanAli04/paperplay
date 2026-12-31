"""Makes PaperPlay's font from Inter:  python player/font/make.py <folder with Inter-Regular.otf and Inter-SemiBold.otf>

Needs fonttools and brotli, which nothing else here uses, so they aren't in any package list. It keeps the letters that
PaperPlay needs, and takes out everything that changes how letters stand beside each other. So a text is exactly as wide
as its letters together, on a phone, on a laptop and on the server. widths.json has the width of each letter.
"""

import json
import sys
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont

HERE = Path(__file__).parent
LETTERS = [
    *range(0x20, 0x7F),
    *range(0xA0, 0x250),
    *range(0x370, 0x400),
    *range(0x400, 0x460),
    *range(0x1E00, 0x1F00),
    *range(0x2010, 0x2028),
    *range(0x2030, 0x2050),
    *range(0x2070, 0x20A0),
    *range(0x20A0, 0x20C1),
    *range(0x2100, 0x2200),
    *range(0x2200, 0x2300),
]


def main() -> None:
    widths: dict[str, dict[str, int]] = {}
    for weight, name in ((400, "Inter-Regular"), (600, "Inter-SemiBold")):
        font = TTFont(Path(sys.argv[1]) / f"{name}.otf")
        options = subset.Options(layout_features=[], hinting=False, desubroutinize=False, notdef_outline=True)
        options.drop_tables += ["GPOS", "GSUB", "GDEF", "DSIG", "STAT"]
        cutter = subset.Subsetter(options)
        cutter.populate(unicodes=LETTERS)
        cutter.subset(font)
        units = font["head"].unitsPerEm
        letters = font.getBestCmap()
        measured = font["hmtx"]
        widths[str(weight)] = {chr(code): round(measured[glyph][0] * 1000 / units) for code, glyph in letters.items()}
        font.save(HERE / f"{name}.otf")
        font.flavor = "woff2"
        font.save(HERE / f"{name}.woff2")
        hhea = font["hhea"]
        print(name, len(letters), "letters, up", hhea.ascent / units, "down", hhea.descent / units)  # noqa: T201
    # Most letters are as wide in groups, so the widths come first: { "612": "abc" }
    grouped = {weight: _by_width(each) for weight, each in widths.items()}
    text = json.dumps(grouped, ensure_ascii=False, indent=1)
    (HERE / "widths.json").write_text(f"{text}\n", "utf-8")


def _by_width(widths: dict[str, int]) -> dict[str, str]:
    groups: dict[int, str] = {}
    for letter, width in widths.items():
        groups[width] = groups.get(width, "") + letter
    return {str(width): letters for width, letters in sorted(groups.items())}


if __name__ == "__main__":
    main()
