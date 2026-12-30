import hashlib

import pymupdf
import pytest
from fastapi.testclient import TestClient

from paperplay_agents.main import app

CODE = "made-up-code-for-this-test"


def small_pdf() -> bytes:
    with pymupdf.open() as pdf:  # type: ignore[no-untyped-call]
        pdf.new_page().insert_text((50, 50), "Hello")
        return bytes(pdf.tobytes())


def test_it_does_not_exist_without_a_code() -> None:
    assert TestClient(app).post("/memory-test", headers={"code": CODE}, content=small_pdf()).status_code == 404


def test_it_answers_once_to_the_right_code(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("MEMORY_TEST_HASH", hashlib.sha256(CODE.encode()).hexdigest())
    ask = TestClient(app)
    assert ask.post("/memory-test", headers={"code": "wrong"}, content=small_pdf()).status_code == 404
    answer = ask.post("/memory-test", headers={"code": CODE}, content=small_pdf())
    assert answer.status_code == 200
    said = answer.json()
    assert said["pdf"]["pages"] == 1
    assert said["pdf"]["letters"] >= len("Hello")
    assert len(said["pictures"]) == 6
    assert ask.post("/memory-test", headers={"code": CODE}, content=small_pdf()).status_code == 404
