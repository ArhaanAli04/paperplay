"""Fetches the trial's papers and turns them into text, for one job on GitHub. The text is never saved.

Use: python trial/papers.py <folder for the text> [--report]
With --report, a paper that can't be fetched is only named, and the job goes on.
"""

import json
import re
import sys
import time
import urllib.request
from html.parser import HTMLParser
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

import pymupdf

BIGGEST = 25 * 1024 * 1024
LONGEST_TEXT = 200_000
# arXiv allows one request every three seconds
PAUSE = 4


class Words(HTMLParser):
    """Keeps what a reader sees on a page."""

    def __init__(self) -> None:
        super().__init__()
        self.parts: list[str] = []
        self.hidden = 0

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        self.hidden += tag in {"script", "style"}
        if tag in {"p", "br", "h1", "h2", "h3", "h4", "li", "tr"}:
            self.parts.append("\n")

    def handle_endtag(self, tag: str) -> None:
        self.hidden -= tag in {"script", "style"}

    def handle_data(self, data: str) -> None:
        if not self.hidden:
            self.parts.append(data)


def text_of(content: bytes) -> str:
    if content[:5] == b"%PDF-":
        with pymupdf.open(stream=content, filetype="pdf") as pages:  # type: ignore[no-untyped-call]
            text = "\n".join(str(page.get_text()) for page in pages)
    else:
        words = Words()
        words.feed(content.decode("utf-8", errors="replace"))
        text = "".join(words.parts)
    return re.sub(r"\n{3,}", "\n\n", re.sub(r"[ \t]+", " ", text)).strip()[:LONGEST_TEXT]


def fetch(address: str) -> bytes:
    if urlparse(address).scheme != "https":
        raise ValueError("only https addresses are allowed")
    request = urllib.request.Request(address, headers={"User-Agent": "PaperPlay trial, one read of a few papers"})  # noqa: S310
    with urllib.request.urlopen(request, timeout=60) as answer:  # noqa: S310
        return bytes(answer.read(BIGGEST))


def get(paper: dict[str, Any], folder: Path) -> bool:
    for address in paper["files"]:
        time.sleep(PAUSE)
        try:
            text = text_of(fetch(address))
        except (OSError, ValueError, RuntimeError) as error:
            print(f"{paper['id']}: {urlparse(address).hostname} didn't work: {error}")
            continue
        plain = re.sub(r"\s+", " ", text).lower()
        missing = [words for words in paper["says"] if words.lower() not in plain]
        host = urlparse(address).hostname
        print(f"{paper['id']}: {len(text)} characters from {host}, not found in it: {missing or 'nothing'}")
        # A scan can misread a few words, but one that says none of them isn't the paper, or has no text
        if len(text) > 3000 and len(missing) < len(paper["says"]):
            (folder / f"{paper['id']}.txt").write_text(text, encoding="utf-8")
            return True
    return False


def main() -> int:
    folder = Path(sys.argv[1])
    folder.mkdir(parents=True, exist_ok=True)
    papers = json.loads((Path(__file__).parent / "papers.json").read_text(encoding="utf-8"))
    without = [paper["id"] for paper in papers if not get(paper, folder)]
    print(f"no text for: {', '.join(without)}" if without else f"all {len(papers)} papers have text")
    return 1 if without and "--report" not in sys.argv else 0


if __name__ == "__main__":
    sys.exit(main())
