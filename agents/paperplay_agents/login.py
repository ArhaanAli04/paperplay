"""Only the owner gets in. Checks the token of every call: its signature, its end, who made it, and the email in it.

Neon Auth signs a token after a sign-in with Google, and it's good for 15 minutes. Anybody can get one from there with
an account of their own. So a real token isn't enough: it has to have the one email that is allowed, and Neon has to
know that the email really belongs to that account. worker/src/login.ts does the same for the calls to Cloudflare.
"""

import asyncio
import json
import time
from collections.abc import Awaitable, Callable, Mapping
from dataclasses import dataclass
from typing import cast
from urllib.parse import urlsplit

import httpx2
import jwt
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PublicKey
from jwt.algorithms import OKPAlgorithm

# The only way in which Neon signs. Whoever sends another one doesn't get to choose how the check is done
ALGORITHM = "EdDSA"
# Two clocks are never quite the same
LEEWAY = 30
# Neon changes its keys now and then. Somebody who sends made-up keys must not make us ask Neon all the time
PAUSE = 60
SOON = 5
LONGEST = 10

type PublicKey = Ed25519PublicKey
type Keys = dict[str, PublicKey]


class Refused(Exception):
    """Says why, in one sentence for people, and with the number that the web uses for it."""

    def __init__(self, status: int, says: str) -> None:
        super().__init__(says)
        self.status, self.says = status, says


NOBODY = "Sign in first."
SOMEBODY_ELSE = "This account can't open PaperPlay."
NOT_SET_UP = "Signing in isn't set up yet."
NEON_IS_AWAY = "Signing in can't be checked right now. Try again in a moment."


@dataclass
class Login:
    """Without both settings, nobody gets in at all."""

    address: str
    email: str
    fetch: Callable[[str], Awaitable[str]] | None = None
    _keys: Keys | None = None
    _asked: float = float("-inf")

    def __post_init__(self) -> None:
        self.address = self.address.rstrip("/")
        self._one = asyncio.Lock()

    @classmethod
    def from_environment(cls, settings: Mapping[str, str]) -> "Login":
        return cls(settings.get("NEON_AUTH_URL", ""), settings.get("ALLOWED_EMAIL", ""))

    async def check(self, header: str | None) -> str:
        """Gives back the owner's email, or raises Refused. `header` is what stands in Authorization."""
        if not (is_safe(self.address) and self.email.strip()):
            raise Refused(503, NOT_SET_UP)
        kind, _, token = (header or "").partition(" ")
        if kind.lower() != "bearer" or not token:
            raise Refused(401, NOBODY)
        origin = _origin(self.address)
        try:
            key = await self._key(str(jwt.get_unverified_header(token).get("kid", "")))
            claims = jwt.decode(
                token,
                key,
                algorithms=[ALGORITHM],
                issuer=origin,
                audience=origin,
                leeway=LEEWAY,
                options={"require": ["exp", "iat", "iss", "aud", "sub"]},
            )
        except jwt.PyJWTError:
            # Nobody is told what exactly is wrong with a token
            raise Refused(401, NOBODY) from None
        email = str(claims.get("email", ""))
        if email.strip().casefold() != self.email.strip().casefold() or claims.get("emailVerified") is not True:
            raise Refused(403, SOMEBODY_ELSE)
        return email

    async def _key(self, name: str) -> PublicKey:
        async with self._one:
            if name not in (self._keys or {}) and time.monotonic() - self._asked >= PAUSE:
                self._asked = time.monotonic()
                self._keys = await self._load()
        if self._keys is None:
            raise Refused(503, NEON_IS_AWAY)
        if name not in self._keys:
            raise jwt.InvalidKeyError("nobody knows this key")
        return self._keys[name]

    async def _load(self) -> Keys | None:
        """Neon's keys by their names, or the old ones if Neon doesn't answer."""
        try:
            said = json.loads(await (self.fetch or _fetch)(f"{self.address}/.well-known/jwks.json"))
            wanted = [one for one in said["keys"] if (one.get("kty"), one.get("crv")) == ("OKP", "Ed25519")]
            return {str(one["kid"]): cast(PublicKey, OKPAlgorithm.from_jwk(json.dumps(one))) for one in wanted}
        except (httpx2.HTTPError, ValueError, LookupError, TypeError, AttributeError, jwt.PyJWTError):
            # So that somebody who has a good token doesn't wait for a whole minute
            self._asked -= PAUSE - SOON
            return self._keys


def is_safe(address: str) -> bool:
    """The keys have to come through a safe connection. Only the test copy has its own sign-in on the same computer."""
    parts = urlsplit(address)
    return bool(parts.hostname) and (
        parts.scheme == "https" or (parts.scheme == "http" and parts.hostname == "127.0.0.1")
    )


def _origin(address: str) -> str:
    parts = urlsplit(address)
    return f"{parts.scheme}://{parts.netloc}"


async def _fetch(address: str) -> str:
    async with httpx2.AsyncClient(timeout=LONGEST) as client:
        answer = await client.get(address)
        answer.raise_for_status()
        return str(answer.text)
