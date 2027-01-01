"""Gives a test an empty database of its own, on the real Postgres that DATABASE_FOR_TESTS names.

On GitHub, that's a container beside the tests. On a computer without one, these tests are left out.
"""

import os
from collections.abc import Iterator
from contextlib import contextmanager
from uuid import uuid4

import psycopg
import pytest
from psycopg import sql
from psycopg.conninfo import make_conninfo

SERVER = os.environ.get("DATABASE_FOR_TESTS", "")
if not SERVER and os.environ.get("CI"):
    raise RuntimeError("GitHub has to run these tests with a real Postgres, so DATABASE_FOR_TESTS has to be set.")
needs_postgres = pytest.mark.skipif(not SERVER, reason="DATABASE_FOR_TESTS isn't set")


@contextmanager
def an_empty_database() -> Iterator[str]:
    """Its address. It's gone again afterwards."""
    name = f"test_{uuid4().hex}"
    with psycopg.connect(SERVER, autocommit=True) as server:
        server.execute(sql.SQL("create database {}").format(sql.Identifier(name)))
        try:
            yield make_conninfo(SERVER, dbname=name)
        finally:
            server.execute(sql.SQL("drop database {} with (force)").format(sql.Identifier(name)))
