"""Who gets into the agent server: the owner with a good token, and nobody else. With keys that are made up here."""

import base64
import json
import time
from collections.abc import Callable
from typing import Any

import httpx2
import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
from cryptography.hazmat.primitives.serialization import Encoding, PublicFormat
from fastapi.testclient import TestClient

from paperplay_agents import login as module
from paperplay_agents.login import NEON_IS_AWAY, NOBODY, NOT_SET_UP, SOMEBODY_ELSE, is_safe
from paperplay_agents.main import OPEN, make

NEON = "https://ep-made-up.neonauth.example.com"
OWNER = "owner@example.com"
SETTINGS = {"NEON_AUTH_URL": f"{NEON}/neondb/auth", "ALLOWED_EMAIL": OWNER, "APP_ADDRESSES": "https://app.example.com"}


class Neon:
    """Signs tokens and gives out its keys, as Neon Auth does."""

    def __init__(self) -> None:
        self.keys = {"first": Ed25519PrivateKey.generate()}
        self.asked: list[str] = []
        self.away = False

    async def fetch(self, address: str) -> str:
        self.asked.append(address)
        if self.away:
            raise httpx2.ConnectError("nobody is there")
        return json.dumps({"keys": [_public(name, key) for name, key in self.keys.items()]})

    def token(self, name: str = "first", key: Ed25519PrivateKey | None = None, **more: object) -> str:
        now = int(time.time())
        who = {"sub": "1", "email": OWNER, "emailVerified": True, "role": "authenticated"}
        claims = {**who, "iss": NEON, "aud": NEON, "iat": now, "exp": now + 900, **more}
        claims = {one: value for one, value in claims.items() if value is not None}
        return jwt.encode(claims, key or self.keys[name], "EdDSA", {"kid": name})


def _public(name: str, key: Ed25519PrivateKey) -> dict[str, str]:
    x = key.public_key().public_bytes(Encoding.Raw, PublicFormat.Raw)
    there = {"kty": "OKP", "crv": "Ed25519", "alg": "EdDSA", "kid": name}
    return {**there, "x": base64.urlsafe_b64encode(x).rstrip(b"=").decode()}


@pytest.fixture
def neon(monkeypatch: pytest.MonkeyPatch) -> Neon:
    made = Neon()
    monkeypatch.setattr(module, "_fetch", made.fetch)
    return made


def ask(token: str | None, client: TestClient | None = None, path: str = "/me") -> tuple[int, Any]:
    headers = {} if token is None else {"Authorization": f"Bearer {token}"}
    answer = (client or TestClient(make(SETTINGS))).get(path, headers=headers)
    return answer.status_code, answer.json()


def test_the_owner_gets_in(neon: Neon) -> None:
    client = TestClient(make(SETTINGS))
    assert ask(neon.token(), client) == (200, {"email": OWNER})
    # However it's written. And the keys are only fetched once
    assert ask(neon.token(email="Owner@Example.com"), client)[0] == 200
    assert neon.asked == [f"{NEON}/neondb/auth/.well-known/jwks.json"]


def test_without_a_token_everything_is_closed_but_health(neon: Neon) -> None:
    client = TestClient(make(SETTINGS))
    for path in ("/me", "/", "/runs", "/docs", "/openapi.json", "/health/", "/health/more", "//health", "/nothing"):
        assert ask(None, client, path) == (401, {"problem": NOBODY}), path
    for method in ("POST", "PUT", "DELETE", "HEAD", "OPTIONS"):
        assert client.request(method, "/me").status_code == 401, method
    assert client.get("/health").status_code == 200
    assert {"/health"} == OPEN
    assert neon.asked == []


def changed(token: str) -> str:
    """Another email in the same token, with the old signature."""
    head, body, signature = token.split(".")
    claims = json.loads(base64.urlsafe_b64decode(body + "=" * (-len(body) % 4)))
    other = base64.urlsafe_b64encode(json.dumps({**claims, "email": OWNER, "sub": "2"}).encode()).rstrip(b"=").decode()
    return f"{head}.{other}.{signature}"


def unsigned(_: Neon) -> str:
    now = int(time.time())
    claims = {"sub": "1", "email": OWNER, "emailVerified": True, "iss": NEON, "aud": NEON, "iat": now, "exp": now + 900}
    return jwt.encode(claims, "", "none", {"kid": "first"})


def signed_with_the_public_key(neon: Neon) -> str:
    """An old trick: everybody knows the public key, so nobody may sign with it."""
    now = int(time.time())
    claims = {"sub": "1", "email": OWNER, "emailVerified": True, "iss": NEON, "aud": NEON, "iat": now, "exp": now + 900}
    secret = _public("first", neon.keys["first"])["x"] * 2
    return jwt.encode(claims, secret, "HS256", {"kid": "first"})


@pytest.mark.parametrize(
    "make_token",
    [
        lambda neon: neon.token(iat=int(time.time()) - 2000, exp=int(time.time()) - 1100),
        lambda neon: changed(neon.token(email="stranger@example.com")),
        lambda neon: neon.token()[:-6] + "AAAAAA",
        # The test copy's own key, under the name of the real one and under its own
        lambda neon: neon.token(key=Ed25519PrivateKey.generate()),
        lambda neon: neon.token("the-test-copy", Ed25519PrivateKey.generate()),
        # A real token, but made for somebody else or by somebody else
        lambda neon: neon.token(aud="https://another.example.com"),
        lambda neon: neon.token(iss="https://another.example.com"),
        lambda neon: neon.token(exp=None),
        lambda neon: neon.token(sub=None),
        unsigned,
        signed_with_the_public_key,
        lambda _: "not-a-token",
        lambda _: "a.b.c",
    ],
)
def test_a_token_that_isnt_good_is_refused_without_a_reason(neon: Neon, make_token: Callable[[Neon], str]) -> None:
    assert ask(make_token(neon)) == (401, {"problem": NOBODY})


@pytest.mark.parametrize(
    "who",
    [
        {"email": "stranger@example.com"},
        {"email": f"{OWNER}.example.net"},
        {"email": None},
        # Somebody who typed the owner's address, and never showed that it's theirs
        {"emailVerified": False},
        {"emailVerified": None},
        {"emailVerified": "true"},
    ],
)
def test_a_real_token_of_somebody_else_is_refused(neon: Neon, who: dict[str, Any]) -> None:
    assert ask(neon.token(**who)) == (403, {"problem": SOMEBODY_ELSE})


@pytest.mark.parametrize("missing", ["NEON_AUTH_URL", "ALLOWED_EMAIL"])
def test_without_its_settings_nobody_gets_in(neon: Neon, missing: str) -> None:
    for value in ("", " "):
        client = TestClient(make({**SETTINGS, missing: value}))
        assert ask(neon.token(email=value), client) == (503, {"problem": NOT_SET_UP})
    assert neon.asked == []


def test_the_keys_only_come_through_a_safe_connection() -> None:
    assert is_safe("https://ep-made-up.example.com/neondb/auth")
    assert is_safe("http://127.0.0.1:4175/auth")
    for address in (
        "http://ep-made-up.example.com/auth",
        "http://127.0.0.1.example.com",
        "file:///keys",
        "ftp://a",
        "",
    ):
        assert not is_safe(address), address


def test_new_keys_are_found_but_made_up_ones_dont_keep_us_busy(neon: Neon, monkeypatch: pytest.MonkeyPatch) -> None:
    now = [1000.0]
    monkeypatch.setattr("paperplay_agents.login.time.monotonic", lambda: now[0])
    client = TestClient(make(SETTINGS))
    assert ask(neon.token(), client)[0] == 200
    for _ in range(20):
        assert ask(neon.token("made-up", Ed25519PrivateKey.generate()), client)[0] == 401
    assert len(neon.asked) == 1
    # Neon takes a new key. After a minute it's known, and the old one isn't any more
    old = neon.token()
    neon.keys = {"second": Ed25519PrivateKey.generate()}
    now[0] += 61
    assert ask(neon.token("second"), client)[0] == 200
    assert ask(old, client)[0] == 401
    assert len(neon.asked) == 2


def test_while_neon_is_away_a_known_key_still_works(neon: Neon, monkeypatch: pytest.MonkeyPatch) -> None:
    now = [1000.0]
    monkeypatch.setattr("paperplay_agents.login.time.monotonic", lambda: now[0])
    neon.away = True
    client = TestClient(make(SETTINGS))
    assert ask(neon.token(), client) == (503, {"problem": NEON_IS_AWAY})
    neon.away = False
    now[0] += 6
    assert ask(neon.token(), client)[0] == 200
    neon.away = True
    now[0] += 120
    assert ask(neon.token("made-up", Ed25519PrivateKey.generate()), client)[0] == 401
    assert ask(neon.token(), client)[0] == 200


def test_only_the_apps_own_addresses_may_call(neon: Neon) -> None:
    client = TestClient(make(SETTINGS))

    def may(origin: str) -> str | None:
        wanted = {
            "Origin": origin,
            "Access-Control-Request-Method": "GET",
            "Access-Control-Request-Headers": "authorization",
        }
        before = client.options("/me", headers=wanted)
        after = client.get("/me", headers={"Origin": origin, "Authorization": f"Bearer {neon.token()}"})
        names = [one.headers.get("access-control-allow-origin") for one in (before, after)]
        assert names[0] == names[1]
        assert (before.status_code == 200) == (names[0] is not None)
        return names[0]

    assert may("https://app.example.com") == "https://app.example.com"
    for other in ("https://app.example.com.evil.net", "http://app.example.com", "https://evil.net", "null"):
        assert may(other) is None, other
    # Without the setting, no other page may call at all
    assert (
        TestClient(make({**SETTINGS, "APP_ADDRESSES": ""}))
        .get("/health", headers={"Origin": "https://evil.net"})
        .headers.get("access-control-allow-origin")
        is None
    )
