"""Makes the app's icons as PNG files from app/public/icon.svg:  cd agents && uv run python ../scripts/icons.py

iPhones and Android cut their own corners, so two of them get a ground without round ones.
"""

from pathlib import Path

import resvg_py

PUBLIC = Path(__file__).parent.parent / "app/public"
ROUND = 'rx="112"'


def main() -> None:
    icon = (PUBLIC / "icon.svg").read_text("utf-8")
    if icon.count(ROUND) != 1:
        raise ValueError("The ground of icon.svg has other corners now.")
    square = icon.replace(ROUND, "")
    for name, svg, size in (
        ("icon-192", icon, 192),
        ("icon-512", icon, 512),
        ("icon-maskable-512", square, 512),
        ("apple-touch-icon", square, 180),
    ):
        made = resvg_py.svg_to_bytes(svg_string=svg, width=size, height=size)
        (PUBLIC / f"{name}.png").write_bytes(bytes(made))


if __name__ == "__main__":
    main()
