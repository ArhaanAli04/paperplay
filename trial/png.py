"""Turns the rough sheets into PNG files for a phone. Use: python trial/png.py <folder with SVG files>"""

import sys
from pathlib import Path

import pymupdf

for svg in sorted(Path(sys.argv[1]).glob("*.svg")):
    with pymupdf.open(svg) as pages:  # type: ignore[no-untyped-call]
        picture = pages[0].get_pixmap()
        picture.save(svg.with_suffix(".png"))
        print(f"{svg.stem}: {picture.width} x {picture.height}")
