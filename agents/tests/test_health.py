from fastapi.testclient import TestClient

from paperplay_agents.main import app


def test_health_answers_without_sign_in() -> None:
    answer = TestClient(app).get("/health")
    assert answer.status_code == 200
    assert answer.json() == {"status": "ok", "database": "not set"}
